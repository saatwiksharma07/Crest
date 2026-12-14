use super::NowPlaying;
use base64::{engine::general_purpose::STANDARD, Engine as _};
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession,
    GlobalSystemMediaTransportControlsSessionManager,
    GlobalSystemMediaTransportControlsSessionMediaProperties,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus,
};
use windows::Storage::Streams::DataReader;

thread_local! {
    static COM_READY: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
}

fn ensure_com() {
    COM_READY.with(|ready| {
        if !ready.get() {
            unsafe {
                use windows::Win32::System::WinRT::{RO_INIT_MULTITHREADED, RoInitialize};
                let _ = RoInitialize(RO_INIT_MULTITHREADED);
            }
            ready.set(true);
        }
    });
}

fn session() -> windows::core::Result<GlobalSystemMediaTransportControlsSession> {
    let manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()?.join()?;
    manager.GetCurrentSession()
}

pub fn query(with_art: bool) -> Option<NowPlaying> {
    ensure_com();
    let session = session().ok()?;
    let props = session.TryGetMediaPropertiesAsync().ok()?.join().ok()?;

    let title = props.Title().map(|s| s.to_string()).unwrap_or_default();
    if title.trim().is_empty() {
        return None;
    }

    let artist = props.Artist().map(|s| s.to_string()).unwrap_or_default();
    let album = props.AlbumTitle().map(|s| s.to_string()).unwrap_or_default();
    let app = session
        .SourceAppUserModelId()
        .map(|s| pretty_app(&s.to_string()))
        .unwrap_or_default();

    let playing = session
        .GetPlaybackInfo()
        .and_then(|info| info.PlaybackStatus())
        .map(|status| status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing)
        .unwrap_or(false);

    let (position, duration) = session
        .GetTimelineProperties()
        .ok()
        .map(|timeline| {
            let position = timeline
                .Position()
                .map(|span| span.Duration as f64 / 10_000_000.0)
                .unwrap_or(0.0);
            let duration = match (timeline.StartTime(), timeline.EndTime()) {
                (Ok(start), Ok(end)) => {
                    (end.Duration.saturating_sub(start.Duration)) as f64 / 10_000_000.0
                }
                _ => 0.0,
            };
            (position, duration)
        })
        .unwrap_or((0.0, 0.0));

    let artwork = if with_art { artwork(&props) } else { None };

    Some(NowPlaying {
        active: true,
        title: title.trim().to_string(),
        artist: artist.trim().to_string(),
        album: album.trim().to_string(),
        app,
        playing,
        position,
        duration,
        artwork,
        can_seek: true,
    })
}

fn artwork(props: &GlobalSystemMediaTransportControlsSessionMediaProperties) -> Option<String> {
    let reference = props.Thumbnail().ok()?;
    let stream = reference.OpenReadAsync().ok()?.join().ok()?;
    let size = stream.Size().ok()? as u32;
    if size == 0 || size > 6_000_000 {
        return None;
    }

    let reader = DataReader::CreateDataReader(&stream).ok()?;
    reader.LoadAsync(size).ok()?.join().ok()?;
    let mut buffer = vec![0u8; size as usize];
    reader.ReadBytes(&mut buffer).ok()?;

    let mime = if buffer.starts_with(&[0xFF, 0xD8]) {
        "image/jpeg"
    } else if buffer.starts_with(&[0x89, b'P', b'N', b'G']) {
        "image/png"
    } else {
        "image/png"
    };

    Some(format!("data:{mime};base64,{}", STANDARD.encode(&buffer)))
}

fn pretty_app(raw: &str) -> String {
    let base = raw.split('!').next().unwrap_or(raw);
    let base = base.rsplit(['\\', '/']).next().unwrap_or(base);
    let base = base.trim_end_matches(".exe").replace('_', " ");
    let lower = base.to_lowercase();

    if lower.contains("spotify") {
        "Spotify".into()
    } else if lower.contains("msedge") || lower.contains("edge") {
        "Edge".into()
    } else if lower.contains("chrome") || lower.contains("chromium") {
        "Browser".into()
    } else if lower.contains("applemusic") || lower.contains("music.ui") || lower.contains("itunes") {
        "Music".into()
    } else if lower.contains("zunemusic") || lower.contains("groove") {
        "Groove".into()
    } else if lower.contains("vlc") {
        "VLC".into()
    } else {
        base
    }
}

pub fn control(action: &str) -> Result<(), String> {
    ensure_com();
    let session = session().map_err(|e| e.to_string())?;
    let result = match action {
        "toggle" => session.TryTogglePlayPauseAsync().and_then(|op| op.join()),
        "next" => session.TrySkipNextAsync().and_then(|op| op.join()),
        "prev" => session.TrySkipPreviousAsync().and_then(|op| op.join()),
        other => return Err(format!("Unknown media action: {other}")),
    };
    result.map(|_| ()).map_err(|e| e.to_string())
}

pub fn seek(position: f64) -> Result<(), String> {
    ensure_com();
    let session = session().map_err(|e| e.to_string())?;
    let ticks = (position * 10_000_000.0).round() as i64;
    session
        .TryChangePlaybackPositionAsync(ticks)
        .and_then(|op| op.join())
        .map(|_| ())
        .map_err(|e| e.to_string())
}
