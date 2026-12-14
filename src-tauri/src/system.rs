use serde::Serialize;
use std::time::{Duration, Instant};
use sysinfo::{Networks, System};
use tauri::{AppHandle, Emitter};

/// Network sample for delta calculation.
#[derive(Clone, Copy)]
struct NetSample {
    rx: u64,
    tx: u64,
    at: Instant,
}

static LAST_NET: std::sync::Mutex<Option<NetSample>> = std::sync::Mutex::new(None);

#[derive(Serialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct Stats {
    pub cpu: f32,
    pub memory_used: u64,
    pub memory_total: u64,
    pub uptime_secs: u64,
    pub battery: Option<u8>,
    pub charging: bool,
    pub os: String,
    pub volume: Option<u8>,
    pub brightness: Option<u8>,
    /// GPU name (first GPU)
    pub gpu_name: Option<String>,
    /// GPU usage percent
    pub gpu_usage: Option<f32>,
    /// GPU memory used (bytes)
    pub gpu_memory_used: Option<u64>,
    /// GPU memory total (bytes)
    pub gpu_memory_total: Option<u64>,
    /// Network download speed (bytes/sec)
    pub net_down: Option<u64>,
    /// Network upload speed (bytes/sec)
    pub net_up: Option<u64>,
}

pub fn snapshot(sys: &mut System, networks: &mut Networks, refresh_net: bool) -> Stats {
    sys.refresh_cpu_usage();
    sys.refresh_memory();
    if refresh_net {
        networks.refresh(true);
    }

    let (battery, charging) = power();
    let (net_down, net_up) = net_speeds(networks);

    Stats {
        cpu: sys.global_cpu_usage(),
        memory_used: sys.used_memory(),
        memory_total: sys.total_memory(),
        uptime_secs: System::uptime().unwrap_or(0),
        battery,
        charging,
        os: std::env::consts::OS.to_string(),
        volume: volume_get().ok(),
        brightness: brightness_get().ok(),
        // sysinfo does not expose system-wide GPU statistics.
        gpu_name: None,
        gpu_usage: None,
        gpu_memory_used: None,
        gpu_memory_total: None,
        net_down,
        net_up,
    }
}

fn net_speeds(networks: &mut Networks) -> (Option<u64>, Option<u64>) {
    let now = Instant::now();
    let mut total_rx = 0u64;
    let mut total_tx = 0u64;

    for (_name, data) in networks.iter() {
        total_rx += data.received();
        total_tx += data.transmitted();
    }

    let mut last = LAST_NET.lock().unwrap();
    let (down, up) = if let Some(prev) = *last {
        let dt = now.duration_since(prev.at).as_secs_f64();
        if dt > 0.0 {
            let down = ((total_rx.saturating_sub(prev.rx)) as f64 / dt) as u64;
            let up = ((total_tx.saturating_sub(prev.tx)) as f64 / dt) as u64;
            (Some(down), Some(up))
        } else {
            (None, None)
        }
    } else {
        (None, None)
    };

    *last = Some(NetSample {
        rx: total_rx,
        tx: total_tx,
        at: now,
    });

    (down, up)
}

pub fn spawn(app: AppHandle) {
    std::thread::spawn(move || {
        let mut sys = match System::new() {
            Ok(sys) => sys,
            Err(_) => return,
        };
        let mut networks = match Networks::new() {
            Ok(networks) => networks,
            Err(_) => return,
        };
        sys.refresh_cpu_usage();
        // CPU usage is a delta, so give the first sample a moment to become meaningful.
        std::thread::sleep(Duration::from_millis(900));

        let mut net_counter = 0u32;
        // Refresh network counters every 2 cycles (4s)
        const NET_REFRESH_EVERY: u32 = 2;

        loop {
            net_counter += 1;

            let refresh_net = net_counter >= NET_REFRESH_EVERY;

            if refresh_net {
                net_counter = 0;
                networks.refresh(true);
            }

            let stats = snapshot(&mut sys, &mut networks, refresh_net);
            let _ = app.emit("crest:stats", &stats);
            std::thread::sleep(Duration::from_secs(2));
        }
    });
}

#[cfg(target_os = "windows")]
fn power() -> (Option<u8>, bool) {
    use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};

    unsafe {
        let mut status = SYSTEM_POWER_STATUS::default();
        if GetSystemPowerStatus(&mut status).is_ok() {
            let has_battery =
                status.BatteryFlag != 128 && status.BatteryLifePercent != u8::MAX;
            let battery = has_battery.then_some(status.BatteryLifePercent);
            (battery, status.ACLineStatus == 1)
        } else {
            (None, true)
        }
    }
}

#[cfg(target_os = "macos")]
fn power() -> (Option<u8>, bool) {
    use std::process::Command;

    let output = match Command::new("pmset").args(["-g", "batt"]).output() {
        Ok(output) => output,
        Err(_) => return (None, false),
    };
    let text = String::from_utf8_lossy(&output.stdout);
    let charging = text
        .lines()
        .next()
        .map(|line| line.contains("AC Power"))
        .unwrap_or(false);
    let battery = text.lines().find(|line| line.contains('%')).and_then(|line| {
        let index = line.find('%')?;
        let digits: String = line[..index]
            .chars()
            .rev()
            .take_while(|c| c.is_ascii_digit())
            .collect();
        digits.chars().rev().collect::<String>().parse::<u8>().ok()
    });
    (battery, charging)
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
fn power() -> (Option<u8>, bool) {
    (None, true)
}

// ---------------------------------------------------------------------------
// Volume + brightness
// ---------------------------------------------------------------------------

/// Windows: two long-lived background threads own the OS control objects.
///
/// Core Audio and WMI interfaces are apartment-bound and expensive to create,
/// so each is opened once and reused. Volume and brightness live on separate
/// threads so a slow WMI call can never add latency to the audio slider, and
/// bursts of slider input are coalesced: while the user drags, only the newest
/// value is applied, so the machine never builds up a backlog of calls.
#[cfg(target_os = "windows")]
mod win_control {
    use std::sync::mpsc::{self, Receiver, Sender, TryRecvError};
    use std::sync::{Mutex, OnceLock};
    use std::time::Duration;

    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{
        eConsole, eRender, IMMDeviceEnumerator, MMDeviceEnumerator,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED,
    };
    use wmi::WMIConnection;

    // ------------------------------------------------------------- audio ----

    enum AudioCommand {
        Set(u8),
        Get(Sender<Result<u8, String>>),
    }

    static AUDIO: OnceLock<Mutex<Sender<AudioCommand>>> = OnceLock::new();

    fn audio_sender() -> &'static Mutex<Sender<AudioCommand>> {
        AUDIO.get_or_init(|| {
            let (tx, rx) = mpsc::channel();
            std::thread::Builder::new()
                .name("crest-audio".into())
                .spawn(move || audio_run(rx))
                .expect("failed to start crest audio thread");
            Mutex::new(tx)
        })
    }

    fn audio_send(command: AudioCommand) -> Result<(), String> {
        audio_sender()
            .lock()
            .map_err(|_| "audio control channel is poisoned".to_string())?
            .send(command)
            .map_err(|_| "audio control thread stopped".to_string())
    }

    pub fn volume_get() -> Result<u8, String> {
        let (reply, answer) = mpsc::channel();
        audio_send(AudioCommand::Get(reply))?;
        answer
            .recv_timeout(Duration::from_millis(1500))
            .map_err(|_| "volume request timed out".to_string())?
    }

    pub fn volume_set(level: u8) -> Result<(), String> {
        audio_send(AudioCommand::Set(level.min(100)))
    }

    fn audio_run(receiver: Receiver<AudioCommand>) {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }

        let mut control: Option<IAudioEndpointVolume> = None;

        while let Ok(first) = receiver.recv() {
            let mut set = None;
            let mut reads: Vec<Sender<Result<u8, String>>> = Vec::new();

            let mut collect = |command: AudioCommand| match command {
                AudioCommand::Set(level) => set = Some(level),
                AudioCommand::Get(reply) => reads.push(reply),
            };

            collect(first);
            loop {
                match receiver.try_recv() {
                    Ok(command) => collect(command),
                    Err(TryRecvError::Empty) => break,
                    Err(TryRecvError::Disconnected) => return,
                }
            }

            if let Some(level) = set {
                let _ = audio_write(&mut control, level);
            }
            if !reads.is_empty() {
                let current = audio_read(&mut control);
                for reply in reads {
                    let _ = reply.send(current.clone());
                }
            }
        }
    }

    fn open_audio() -> Result<IAudioEndpointVolume, String> {
        unsafe {
            let enumerator: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                    .map_err(|error| format!("audio enumerator: {error}"))?;
            let device = enumerator
                .GetDefaultAudioEndpoint(eRender, eConsole)
                .map_err(|error| format!("default audio endpoint: {error}"))?;
            device
                .Activate(CLSCTX_ALL, None)
                .map_err(|error| format!("activate volume control: {error}"))
        }
    }

    fn audio_read(control: &mut Option<IAudioEndpointVolume>) -> Result<u8, String> {
        if control.is_none() {
            *control = Some(open_audio()?);
        }
        let endpoint = control.as_ref().expect("audio control was just created");
        match unsafe { endpoint.GetMasterVolumeLevelScalar() } {
            Ok(level) => Ok((level.clamp(0.0, 1.0) * 100.0).round() as u8),
            Err(error) => {
                // Force a fresh endpoint on the next request; the default
                // device may have changed while the app was running.
                *control = None;
                Err(format!("read volume: {error}"))
            }
        }
    }

    fn audio_write(control: &mut Option<IAudioEndpointVolume>, level: u8) -> Result<(), String> {
        if control.is_none() {
            *control = Some(open_audio()?);
        }
        let endpoint = control.as_ref().expect("audio control was just created");
        let result = unsafe {
            endpoint.SetMasterVolumeLevelScalar(f32::from(level.min(100)) / 100.0, std::ptr::null())
        };
        if let Err(error) = result {
            *control = None;
            return Err(format!("set volume: {error}"));
        }
        Ok(())
    }

    // ------------------------------------------------------------ display ----

    enum DisplayCommand {
        Set(u8),
        Get(Sender<Result<u8, String>>),
    }

    static DISPLAY: OnceLock<Mutex<Sender<DisplayCommand>>> = OnceLock::new();

    fn display_sender() -> &'static Mutex<Sender<DisplayCommand>> {
        DISPLAY.get_or_init(|| {
            let (tx, rx) = mpsc::channel();
            std::thread::Builder::new()
                .name("crest-display".into())
                .spawn(move || display_run(rx))
                .expect("failed to start crest display thread");
            Mutex::new(tx)
        })
    }

    fn display_send(command: DisplayCommand) -> Result<(), String> {
        display_sender()
            .lock()
            .map_err(|_| "display control channel is poisoned".to_string())?
            .send(command)
            .map_err(|_| "display control thread stopped".to_string())
    }

    pub fn brightness_get() -> Result<u8, String> {
        let (reply, answer) = mpsc::channel();
        display_send(DisplayCommand::Get(reply))?;
        answer
            .recv_timeout(Duration::from_millis(2500))
            .map_err(|_| "brightness request timed out".to_string())?
    }

    pub fn brightness_set(level: u8) -> Result<(), String> {
        display_send(DisplayCommand::Set(level.min(100)))
    }

    struct Display {
        wmi: Option<WMIConnection>,
        path: Option<String>,
    }

    fn display_run(receiver: Receiver<DisplayCommand>) {
        // `wmi` initializes COM (and the process security defaults) itself on
        // first use; doing it here would skip that setup.
        let mut display = Display {
            wmi: None,
            path: None,
        };

        while let Ok(first) = receiver.recv() {
            let mut set = None;
            let mut reads: Vec<Sender<Result<u8, String>>> = Vec::new();

            let mut collect = |command: DisplayCommand| match command {
                DisplayCommand::Set(level) => set = Some(level),
                DisplayCommand::Get(reply) => reads.push(reply),
            };

            collect(first);
            loop {
                match receiver.try_recv() {
                    Ok(command) => collect(command),
                    Err(TryRecvError::Empty) => break,
                    Err(TryRecvError::Disconnected) => return,
                }
            }

            if let Some(level) = set {
                let _ = display_write(&mut display, level);
            }
            if !reads.is_empty() {
                let current = display_read(&mut display);
                for reply in reads {
                    let _ = reply.send(current.clone());
                }
            }
        }
    }

    fn connect_wmi() -> Result<WMIConnection, String> {
        WMIConnection::with_namespace_path("ROOT\\WMI")
            .map_err(|error| format!("connect WMI: {error}"))
    }

    #[derive(serde::Deserialize)]
    #[allow(non_snake_case)]
    struct BrightnessRow {
        CurrentBrightness: u8,
    }

    #[derive(serde::Deserialize)]
    #[allow(non_snake_case)]
    struct MethodRow {
        #[serde(rename = "__Path")]
        __Path: String,
    }

    /// The brightness class used only to resolve the method signature; it has
    /// no instance fields, so the struct is empty.
    #[allow(non_camel_case_types)]
    #[derive(serde::Deserialize)]
    struct WmiMonitorBrightnessMethods;

    #[derive(serde::Serialize)]
    #[allow(non_snake_case)]
    struct SetBrightnessInput {
        Timeout: u32,
        Brightness: u8,
    }

    fn display_connection(display: &mut Display) -> Result<&WMIConnection, String> {
        if display.wmi.is_none() {
            display.wmi = Some(connect_wmi()?);
        }
        Ok(display.wmi.as_ref().expect("WMI connection was just created"))
    }

    fn display_read(display: &mut Display) -> Result<u8, String> {
        let result = display_connection(display)?.raw_query::<BrightnessRow>(
            "SELECT CurrentBrightness FROM WmiMonitorBrightness",
        );
        match result {
            Ok(rows) => rows
                .into_iter()
                .next()
                .map(|row| row.CurrentBrightness.min(100))
                .ok_or_else(|| "no brightness sensor".to_string()),
            Err(error) => {
                display.wmi = None;
                display.path = None;
                Err(format!("read brightness: {error}"))
            }
        }
    }

    fn display_write(display: &mut Display, level: u8) -> Result<(), String> {
        if display.path.is_none() {
            let rows = display_connection(display)?.raw_query::<MethodRow>(
                "SELECT * FROM WmiMonitorBrightnessMethods",
            );
            match rows {
                Ok(rows) => {
                    display.path = rows.into_iter().next().map(|row| row.__Path);
                }
                Err(error) => {
                    display.wmi = None;
                    return Err(format!("query brightness methods: {error}"));
                }
            }
        }

        let path = match display.path.clone() {
            Some(path) => path,
            None => return Err("no controllable display".to_string()),
        };

        let result = display_connection(display)?
            .exec_instance_method::<WmiMonitorBrightnessMethods, ()>(
                &path,
                "WmiSetBrightness",
                SetBrightnessInput {
                    Timeout: 1,
                    Brightness: level.min(100),
                },
            );

        match result {
            Ok(()) => Ok(()),
            Err(error) => {
                // The instance path is tied to a display/edid; if it stopped
                // working, rediscover it on the next set.
                display.path = None;
                display.wmi = None;
                Err(format!("set brightness: {error}"))
            }
        }
    }
}

#[cfg(target_os = "windows")]
pub fn volume_get() -> Result<u8, String> {
    win_control::volume_get()
}

#[cfg(target_os = "windows")]
pub fn volume_set(level: u8) -> Result<(), String> {
    win_control::volume_set(level)
}

#[cfg(target_os = "macos")]
pub fn volume_get() -> Result<u8, String> {
    let output = std::process::Command::new("osascript")
        .args(["-e", "output volume of (get volume settings)"])
        .output()
        .map_err(|e| e.to_string())?;
    let text = String::from_utf8_lossy(&output.stdout).trim().to_string();
    text.parse::<u8>().map_err(|_| "could not parse volume".to_string())
}

#[cfg(target_os = "macos")]
pub fn volume_set(level: u8) -> Result<(), String> {
    let _ = std::process::Command::new("osascript")
        .args(["-e", &format!("set volume output volume {}", level)])
        .output()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
pub fn volume_get() -> Result<u8, String> {
    Err("unsupported".into())
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
pub fn volume_set(_level: u8) -> Result<(), String> {
    Err("unsupported".into())
}

#[cfg(target_os = "windows")]
pub fn brightness_get() -> Result<u8, String> {
    win_control::brightness_get()
}

#[cfg(target_os = "windows")]
pub fn brightness_set(level: u8) -> Result<(), String> {
    win_control::brightness_set(level)
}

#[cfg(target_os = "macos")]
pub fn brightness_get() -> Result<u8, String> {
    Err("unsupported".into())
}

#[cfg(target_os = "macos")]
pub fn brightness_set(_level: u8) -> Result<(), String> {
    Err("unsupported".into())
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
pub fn brightness_get() -> Result<u8, String> {
    Err("unsupported".into())
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
pub fn brightness_set(_level: u8) -> Result<(), String> {
    Err("unsupported".into())
}
