use serde::Serialize;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

#[cfg(target_os = "windows")]
mod windows;
#[cfg(target_os = "macos")]
mod macos;

#[derive(Serialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct NowPlaying {
    pub active: bool,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub app: String,
    pub playing: bool,
    pub position: f64,
    pub duration: f64,
    pub artwork: Option<String>,
    pub can_seek: bool,
}

fn query(with_art: bool) -> Option<NowPlaying> {
    #[cfg(target_os = "windows")]
    {
        windows::query(with_art)
    }
    #[cfg(target_os = "macos")]
    {
        let _ = with_art;
        macos::query()
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        let _ = with_art;
        None
    }
}

/// Artwork cached for the track the poller last saw, so one-off refreshes
/// (after a control or seek) keep the pill thumbnail instead of blanking it.
static LAST_ART: Mutex<Option<(String, Option<String>)>> = Mutex::new(None);

fn track_key(now: &NowPlaying) -> String {
    format!(
        "{}\u{1f}{}\u{1f}{}\u{1f}{}",
        now.title, now.artist, now.album, now.app
    )
}

pub fn current() -> NowPlaying {
    let mut now = query(false).unwrap_or_default();
    if now.active {
        let key = track_key(&now);
        if let Ok(last) = LAST_ART.lock() {
            if let Some((cached, artwork)) = last.as_ref() {
                if *cached == key {
                    now.artwork = artwork.clone();
                }
            }
        }
    }
    now
}

/// Polls the OS media session and re-emits only useful changes.
/// Reduced to 500ms (2Hz) - still responsive, much lighter on resources.
pub fn spawn(app: AppHandle) {
    std::thread::spawn(move || {
        let mut last_key = String::new();
        let mut artwork: Option<String> = None;

        loop {
            let mut now = current();
            if now.active {
                let key = track_key(&now);
                if key != last_key {
                    last_key = key;
                    artwork = query(true).and_then(|full| full.artwork);
                    if let Ok(mut last) = LAST_ART.lock() {
                        *last = Some((last_key.clone(), artwork.clone()));
                    }
                }
                now.artwork = artwork.clone();
            } else {
                last_key.clear();
                artwork = None;
                if let Ok(mut last) = LAST_ART.lock() {
                    *last = None;
                }
            }

            let _ = app.emit("crest:now-playing", &now);
            std::thread::sleep(Duration::from_millis(500));
        }
    });
}

fn refresh(app: &AppHandle) {
    // Media apps often update their session a beat after accepting a command.
    std::thread::sleep(Duration::from_millis(45));
    let _ = app.emit("crest:now-playing", &current());
}

#[tauri::command]
pub fn media_control(app: AppHandle, action: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    let result = windows::control(&action);
    #[cfg(target_os = "macos")]
    let result = macos::control(&action);
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let result: Result<(), String> = {
        let _ = &action;
        Err("Media control is not supported on this platform yet".into())
    };

    if result.is_ok() {
        refresh(&app);
    }
    result
}

#[tauri::command]
pub fn media_seek(app: AppHandle, position: f64) -> Result<(), String> {
    let position = position.max(0.0);

    #[cfg(target_os = "windows")]
    let result = windows::seek(position);
    #[cfg(target_os = "macos")]
    let result = macos::seek(position);
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let result: Result<(), String> = {
        let _ = position;
        Err("Seeking is not supported on this platform yet".into())
    };

    if result.is_ok() {
        refresh(&app);
    }
    result
}
