mod clipboard;
mod hover;
mod media;
mod power;
mod settings;
mod system;
mod tray;

use settings::{AppState, HitRect, Settings};
use tauri::{Manager, PhysicalPosition, State, WebviewWindow};

#[tauri::command]
fn set_hit_rect(state: State<'_, AppState>, rect: HitRect) {
    *state.hit.lock().unwrap() = rect;
}

#[tauri::command]
fn pointer_inside() -> bool {
    hover::inside()
}

#[tauri::command]
fn set_dragging(active: bool) {
    hover::set_dragging(active);
}

#[tauri::command]
fn get_settings(state: State<'_, AppState>) -> Settings {
    state.settings.lock().unwrap().clone()
}

#[tauri::command]
fn update_settings(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    settings: Settings,
) -> Result<(), String> {
    let previous = state.settings.lock().unwrap().launch_at_login;

    settings::save(&app, &settings)?;

    if previous != settings.launch_at_login {
        if let Err(error) = settings::set_autostart(settings.launch_at_login) {
            eprintln!("crest: could not update launch at login: {error}");
        }
    }

    *state.settings.lock().unwrap() = settings.clone();

    if let Some(window) = app.get_webview_window("main") {
        place_window(&window, &settings);
    }

    // No echo event: the UI is the only writer and already has this state.
    // Emitting it back could land after a newer slider change and undo it.
    Ok(())
}

#[tauri::command]
fn get_stats() -> system::Stats {
    match (sysinfo::System::new(), sysinfo::Networks::new()) {
        (Ok(mut system), Ok(mut networks)) => {
            system::snapshot(&mut system, &mut networks, true)
        }
        _ => system::Stats::default(),
    }
}

#[tauri::command]
fn system_volume_get() -> Result<u8, String> {
    system::volume_get()
}

#[tauri::command]
fn system_volume_set(level: u8) -> Result<(), String> {
    system::volume_set(level)
}

#[tauri::command]
fn system_brightness_get() -> Result<u8, String> {
    system::brightness_get()
}

#[tauri::command]
fn system_brightness_set(level: u8) -> Result<(), String> {
    system::brightness_set(level)
}

#[tauri::command]
fn get_now_playing() -> media::NowPlaying {
    media::current()
}

#[tauri::command]
fn get_note(app: tauri::AppHandle) -> String {
    settings::read_note(&app)
}

#[tauri::command]
fn save_note(app: tauri::AppHandle, text: String) -> Result<(), String> {
    settings::write_note(&app, &text)
}

#[tauri::command]
fn hide_island(app: tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
}

#[tauri::command]
fn quit_app(app: tauri::AppHandle) {
    app.exit(0);
}

pub(crate) fn place_window(window: &WebviewWindow, settings: &Settings) {
    if let Ok(Some(monitor)) = window.primary_monitor() {
        if let Ok(size) = window.outer_size() {
            let scale = monitor.scale_factor();
            let area = monitor.size().width as i32;
            let base = match settings.align.as_str() {
                "left" => monitor.position().x + (24.0 * scale) as i32,
                "right" => {
                    monitor.position().x + area - size.width as i32 - (24.0 * scale) as i32
                }
                _ => monitor.position().x + (area - size.width as i32) / 2,
            };
            let x = base + (settings.offset_x.clamp(-800, 800) as f64 * scale).round() as i32;
            let y = monitor.position().y
                + (settings.offset_y.clamp(0, 400) as f64 * scale).round() as i32;
            let max_x = monitor.position().x + area - size.width as i32;
            let x = x.clamp(monitor.position().x, max_x.max(monitor.position().x));
            let _ = window.set_position(PhysicalPosition::new(x, y));
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            set_hit_rect,
            pointer_inside,
            set_dragging,
            get_settings,
            update_settings,
            get_stats,
            system_volume_get,
            system_volume_set,
            system_brightness_get,
            system_brightness_set,
            get_now_playing,
            get_note,
            save_note,
            hide_island,
            quit_app,
            media::media_control,
            media::media_seek,
            clipboard::list_clips,
            clipboard::copy_clip,
            clipboard::delete_clip,
            clipboard::clear_clips,
            power::power_sleep,
            power::power_restart,
            power::power_shutdown
        ])
        .setup(|app| {
            let settings = settings::load(app.handle());
            app.manage(AppState::new(settings.clone()));

            #[cfg(target_os = "macos")]
            {
                app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            }

            if let Some(window) = app.get_webview_window("main") {
                #[cfg(target_os = "macos")]
                let _ = window.set_visible_on_all_workspaces(true);

                place_window(&window, &settings);
                let _ = window.show();
                // Start click-through; the hover poller enables input over the island.
                let _ = window.set_ignore_cursor_events(true);
            }

            hover::spawn(app.handle().clone());
            system::spawn(app.handle().clone());
            media::spawn(app.handle().clone());
            clipboard::spawn(app.handle().clone());
            tray::build(app.handle())?;

            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Crest");
}
