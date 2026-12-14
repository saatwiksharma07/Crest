use super::NowPlaying;
use std::process::Command;

const SEP: char = '\u{1f}';

fn osascript(script: &str) -> Option<String> {
    let output = Command::new("osascript")
        .arg("-e")
        .arg(script)
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    Some(String::from_utf8_lossy(&output.stdout).trim_end().to_string())
}

const QUERY: &str = r#"
set d to (ASCII character 31)
if application "Spotify" is running then
  tell application "Spotify"
    if player state is stopped then return ""
    set t to name of current track
    set ar to artist of current track
    set al to album of current track
    set st to (player state as string)
    set ps to player position
    set du to ((duration of current track) / 1000)
    set au to artwork url of current track
  end tell
  return "Spotify" & d & t & d & ar & d & al & d & st & d & (ps as string) & d & (du as string) & d & au
else if application "Music" is running then
  tell application "Music"
    if player state is stopped then return ""
    set t to name of current track
    set ar to artist of current track
    set al to album of current track
    set st to (player state as string)
    set ps to player position
    set du to duration of current track
  end tell
  return "Music" & d & t & d & ar & d & al & d & st & d & (ps as string) & d & (du as string) & d
end if
return ""
"#;

pub fn query() -> Option<NowPlaying> {
    let raw = osascript(QUERY)?;
    if raw.is_empty() {
        return None;
    }
    let parts: Vec<&str> = raw.split(SEP).collect();
    if parts.len() < 7 {
        return None;
    }
    Some(NowPlaying {
        active: true,
        title: parts[1].trim().to_string(),
        artist: parts[2].trim().to_string(),
        album: parts[3].trim().to_string(),
        app: parts[0].trim().to_string(),
        playing: parts[4].contains("playing"),
        position: parts[5].trim().parse().unwrap_or(0.0),
        duration: parts[6].trim().parse().unwrap_or(0.0),
        artwork: parts
            .get(7)
            .map(|value| value.trim())
            .filter(|value| value.starts_with("http"))
            .map(|value| value.to_string()),
        can_seek: true,
    })
}

pub fn seek(position: f64) -> Result<(), String> {
    for player in ["Spotify", "Music"] {
        let script = format!(
            r#"if application "{player}" is running then
  tell application "{player}" to set player position to {position}
  return "ok"
end if
return """#
        );
        if osascript(&script).as_deref() == Some("ok") {
            return Ok(());
        }
    }
    Err("No supported player is running".into())
}

pub fn control(action: &str) -> Result<(), String> {
    let verb = match action {
        "toggle" => "playpause",
        "next" => "next track",
        "prev" => "previous track",
        other => return Err(format!("Unknown media action: {other}")),
    };

    for player in ["Spotify", "Music"] {
        let script = format!(
            r#"if application "{player}" is running then
  tell application "{player}" to {verb}
  return "ok"
end if
return """#
        );
        if osascript(&script).as_deref() == Some("ok") {
            return Ok(());
        }
    }

    Err("No supported player is running".into())
}
