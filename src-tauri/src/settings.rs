use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::Manager;

/// Everything the island remembers between launches.
#[derive(Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Settings {
    /// "hover", "click" or "hold" (rest for 1.5s).
    pub trigger: String,
    pub size: String,
    pub use_24h: bool,
    pub show_seconds: bool,
    pub launch_at_login: bool,
    /// Accent palette: ember, grove, tide, slate.
    pub theme: String,
    /// Surface treatment: classic, liquid, candy, acrylic.
    pub glass: String,
    /// Backdrop blur strength in CSS pixels.
    pub blur: i32,
    pub align: String,
    pub offset_x: i32,
    pub offset_y: i32,
    pub show_battery: bool,
    pub show_lyrics: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            trigger: "hover".to_string(),
            size: "small".to_string(),
            use_24h: true,
            show_seconds: false,
            launch_at_login: true,  // Auto-start on login
            theme: "ember".to_string(),
            glass: "classic".to_string(),
            blur: 22,
            align: "center".to_string(),
            offset_x: 0,
            // Sit just under the macOS menu bar, a hair below the Windows top edge.
            offset_y: if cfg!(target_os = "macos") { 28 } else { 6 },
            show_battery: true,
            show_lyrics: true,
        }
    }
}

/// The interactive part of the island, in CSS pixels relative to the window.
#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
pub struct HitRect {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

impl Default for HitRect {
    fn default() -> Self {
        Self {
            x: 144.0,
            y: 6.0,
            w: 252.0,
            h: 36.0,
        }
    }
}

pub struct AppState {
    pub settings: Mutex<Settings>,
    pub hit: Mutex<HitRect>,
}

impl AppState {
    pub fn new(settings: Settings) -> Self {
        Self {
            settings: Mutex::new(settings),
            hit: Mutex::new(HitRect::default()),
        }
    }
}

pub fn app_dir(app: &tauri::AppHandle) -> PathBuf {
    app.path()
        .app_config_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
}

pub fn load(app: &tauri::AppHandle) -> Settings {
    let path = app_dir(app).join("settings.json");
    fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default()
}

pub fn save(app: &tauri::AppHandle, settings: &Settings) -> Result<(), String> {
    let dir = app_dir(app);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let raw = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
    fs::write(dir.join("settings.json"), raw).map_err(|e| e.to_string())
}

fn note_path(app: &tauri::AppHandle) -> PathBuf {
    app_dir(app).join("note.txt")
}

pub fn read_note(app: &tauri::AppHandle) -> String {
    fs::read_to_string(note_path(app)).unwrap_or_default()
}

pub fn write_note(app: &tauri::AppHandle, text: &str) -> Result<(), String> {
    let dir = app_dir(app);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    fs::write(note_path(app), text).map_err(|e| e.to_string())
}

// ---------------------------------------------------------------- autostart

#[cfg(target_os = "windows")]
pub fn set_autostart(enabled: bool) -> Result<(), String> {
    use std::process::Command;

    const KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
    if enabled {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let value = format!("\"{}\" --autostart", exe.display());
        let status = Command::new("reg")
            .args(["add", KEY, "/v", "Crest", "/t", "REG_SZ", "/d", &value, "/f"])
            .status()
            .map_err(|e| e.to_string())?;
        if status.success() {
            Ok(())
        } else {
            Err("reg add failed".into())
        }
    } else {
        // Deleting a value that does not exist is fine: we only care that it is gone.
        let _ = Command::new("reg")
            .args(["delete", KEY, "/v", "Crest", "/f"])
            .status();
        Ok(())
    }
}

#[cfg(target_os = "macos")]
pub fn set_autostart(enabled: bool) -> Result<(), String> {
    use std::process::Command;

    let home = std::env::var("HOME").map_err(|_| "HOME is not set".to_string())?;
    let agents = PathBuf::from(&home).join("Library/LaunchAgents");
    let plist = agents.join("com.saatwik.crest.plist");

    if enabled {
        fs::create_dir_all(&agents).map_err(|e| e.to_string())?;
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let exe = exe.to_string_lossy().replace('&', "&amp;");
        let body = format!(
            r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.saatwik.crest</string>
  <key>ProgramArguments</key>
  <array><string>{exe}</string><string>--autostart</string></array>
  <key>RunAtLoad</key><true/>
  <key>ProcessType</key><string>Interactive</string>
</dict>
</plist>
"#
        );
        fs::write(&plist, body).map_err(|e| e.to_string())?;
        let _ = Command::new("launchctl").args(["load", "-w"]).arg(&plist).status();
        Ok(())
    } else {
        let _ = Command::new("launchctl").args(["unload", "-w"]).arg(&plist).status();
        let _ = fs::remove_file(&plist);
        Ok(())
    }
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
pub fn set_autostart(_enabled: bool) -> Result<(), String> {
    Err("Autostart is only wired up for Windows and macOS".into())
}
