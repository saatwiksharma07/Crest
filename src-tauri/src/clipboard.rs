use arboard::{Clipboard, ImageData};
use serde::Serialize;
use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};

/// How many screenshots the pinboard keeps before recycling the oldest.
const LIMIT: usize = 15;

/// A clipboard image that has just been read. `copy_clip` sets this so the
/// watcher does not pin the same picture again when we put it back.
static SKIP_HASH: AtomicU64 = AtomicU64::new(0);

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Clip {
    pub id: String,
    pub path: String,
    pub created: u64,
    pub width: u32,
    pub height: u32,
}

fn dir(app: &AppHandle) -> PathBuf {
    crate::settings::app_dir(app).join("clipboard")
}

fn announce(app: &AppHandle) {
    let _ = app.emit("crest:clipboard", all(app));
}

fn all(app: &AppHandle) -> Vec<Clip> {
    let dir = dir(app);
    let _ = std::fs::create_dir_all(&dir);

    let mut items: Vec<Clip> = std::fs::read_dir(&dir)
        .map(|entries| {
            entries
                .filter_map(|entry| entry.ok())
                .filter_map(|entry| {
                    let path = entry.path();
                    if path.extension()?.to_str()? != "png" {
                        return None;
                    }
                    let id = path.file_stem()?.to_str()?.to_string();
                    if !valid_id(&id) {
                        return None;
                    }
                    let created = id
                        .strip_prefix("clip-")
                        .and_then(|stamp| stamp.parse::<u64>().ok())
                        .unwrap_or(0);
                    let (width, height) = image::image_dimensions(&path).unwrap_or((0, 0));
                    Some(Clip {
                        id,
                        path: path.to_string_lossy().to_string(),
                        created,
                        width,
                        height,
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    items.sort_by(|a, b| b.created.cmp(&a.created));

    for stale in items.iter().skip(LIMIT) {
        let _ = std::fs::remove_file(&stale.path);
    }
    items.truncate(LIMIT);
    items
}

fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

fn file_for(app: &AppHandle, id: &str) -> Option<PathBuf> {
    if !valid_id(id) {
        return None;
    }
    let path = dir(app).join(format!("{id}.png"));
    path.is_file().then_some(path)
}

fn digest(bytes: &[u8], width: usize, height: usize) -> u64 {
    let mut hasher = DefaultHasher::new();
    width.hash(&mut hasher);
    height.hash(&mut hasher);
    bytes.hash(&mut hasher);
    hasher.finish()
}

fn save(app: &AppHandle, image: ImageData<'_>) -> Option<Clip> {
    let dir = dir(app);
    std::fs::create_dir_all(&dir).ok()?;

    let mut stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .ok()?
        .as_millis() as u64;
    let mut path = dir.join(format!("clip-{stamp}.png"));
    while path.exists() {
        stamp += 1;
        path = dir.join(format!("clip-{stamp}.png"));
    }

    let rgba =
        image::RgbaImage::from_raw(image.width as u32, image.height as u32, image.bytes.to_vec())?;
    image::DynamicImage::ImageRgba8(rgba)
        .save_with_format(&path, image::ImageFormat::Png)
        .ok()?;

    announce(app);
    all(app).into_iter().find(|clip| clip.id == format!("clip-{stamp}"))
}

#[cfg(target_os = "windows")]
fn sequence() -> u32 {
    unsafe { windows::Win32::System::DataExchange::GetClipboardSequenceNumber() }
}

#[cfg(not(target_os = "windows"))]
fn sequence() -> u32 {
    0
}

/// Watches the OS clipboard for images and pins each new one. Screenshots from
/// Snipping Tool, Win+Shift+S and Cmd+Shift+4 all land here as images.
/// Polls at 800ms - reduces CPU/memory while still catching screenshots quickly.
pub fn spawn(app: AppHandle) {
    all(&app);

    std::thread::spawn(move || {
        let mut last_seq = sequence();
        let mut last_hash = 0u64;

        loop {
            std::thread::sleep(Duration::from_millis(800));

            let seq = sequence();
            if cfg!(target_os = "windows") && seq == last_seq {
                continue;
            }
            // Give the source app a moment to finish filling the clipboard.
            std::thread::sleep(Duration::from_millis(90));

            let image = Clipboard::new().and_then(|mut clipboard| clipboard.get_image());
            last_seq = sequence();

            let Ok(image) = image else { continue };
            if image.width == 0 || image.height == 0 {
                continue;
            }

            let hash = digest(&image.bytes, image.width, image.height);
            if hash == SKIP_HASH.swap(0, Ordering::SeqCst) {
                last_hash = hash;
                continue;
            }
            if hash == last_hash {
                continue;
            }
            last_hash = hash;

            let _ = save(&app, image);
        }
    });
}

#[tauri::command]
pub fn list_clips(app: AppHandle) -> Vec<Clip> {
    all(&app)
}

#[tauri::command]
pub fn copy_clip(app: AppHandle, id: String) -> Result<(), String> {
    let path = file_for(&app, &id).ok_or_else(|| "That screenshot is gone".to_string())?;
    let rgba = image::open(path)
        .map_err(|e| e.to_string())?
        .to_rgba8();
    let (width, height) = rgba.dimensions();
    let bytes = rgba.into_raw();
    SKIP_HASH.store(digest(&bytes, width as usize, height as usize), Ordering::SeqCst);

    let mut clipboard = Clipboard::new().map_err(|e| e.to_string())?;
    clipboard
        .set_image(ImageData {
            width: width as usize,
            height: height as usize,
            bytes: bytes.into(),
        })
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_clip(app: AppHandle, id: String) -> Result<(), String> {
    if let Some(path) = file_for(&app, &id) {
        std::fs::remove_file(path).map_err(|e| e.to_string())?;
    }
    announce(&app);
    Ok(())
}

#[tauri::command]
pub fn clear_clips(app: AppHandle) -> Result<(), String> {
    for clip in all(&app) {
        let _ = std::fs::remove_file(clip.path);
    }
    announce(&app);
    Ok(())
}
