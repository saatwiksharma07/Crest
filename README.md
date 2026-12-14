# Crest

A quiet glass island that lives at the top of your screen. Hover the pill and it
opens into a small card with what is playing, how your machine is doing, and a
scratchpad that stays on your machine.

Crest is a Tauri 2 app (Rust + React + TypeScript) for **Windows and macOS**.
When the island is closed the window is fully click-through, so it never steals
a click from the app underneath.

## What is in v0.1

- **Island pill** — clock, date, animated now-playing bars and battery. When a
  track has artwork, the pill mark becomes the album cover. Open it by hovering,
  clicking, or resting on the pill for 1.5 s (choose in Settings); `Esc`
  collapses.
- **Now playing** — title, artist, album, artwork, and play/pause, next/previous.
  Controls act on pointer-down, and the new state is held until the player
  confirms it, so there is no wait for the poll. The progress bar runs on a local
  clock that only re-syncs when the player’s timeline actually moves, which keeps
  the bar and lyrics smooth even though Windows media apps publish their position
  in coarse bursts.
  - Seek by clicking or dragging anywhere on the progress bar (arrow keys work
    when it is focused).
  - Synced lyrics under the track, highlighted line by line and advanced at
    ~8 fps so they stay in step with the music. Plain lyrics are shown when no
    timestamps exist, and “Lyrics not available” otherwise.
  - Windows: System Media Transport Controls (works with Spotify, browsers,
    Groove, most native players).
  - macOS: Spotify and Music via AppleScript.
- **System** — CPU, memory, battery and uptime, refreshed every two seconds.
- **Quick note** — a local, autosaved scratchpad.
- **Clips** — a pinboard between Note and Settings. Every screenshot you copy
  (Win+Shift+S, PrtScn, ⌘⇧4, Snipping Tool…) is pinned automatically. Up to 15
  images are kept on disk; the oldest is recycled. Click a card to copy it back,
  or drag it straight into another app as a real PNG file.
- **Settings** — open trigger (hover / click / rest), three sizes (small,
  medium, large), lyrics, clock/seconds, battery, launch at login, four accent
  themes (Ember, Grove, Tide, Slate), four glass treatments (Classic, Liquid,
  Candy, Acrylic) with adjustable frost and backdrop blur, and island position
  (left/centre/right with top and side offsets).
- **Tray** — open, hide, quit. Closing the window hides it.
- **Click-through** — a native cursor poll (not the webview) decides when the
  window should accept input, so the island is hoverable even while transparent
  to clicks. Dragging a clip temporarily holds the window interactive.

Settings, the note and pinned clips are stored in the platform app config
directory:

- Windows: `%APPDATA%\com.saatwik.crest\`
- macOS: `~/Library/Application Support/com.saatwik.crest/`

Pinned screenshots live in `clipboard/` as `clip-<timestamp>.png`. They survive
restarts and are pruned to the newest 15.

## Requirements

| Tool | Version |
| --- | --- |
| Node | 20+ (24 used here) |
| Rust | stable (1.77+) |
| Windows | MSVC Build Tools + Windows SDK |
| macOS | Xcode Command Line Tools |

## Run it

```bash
npm install
npm run tauri dev
```

The app starts at the top centre of the primary display. The first `dev` run
compiles the Rust side, so it takes a few minutes.

To build an installer:

```bash
npm run tauri build
```

- Windows: `.msi` / `.exe` under `src-tauri/target/release/bundle/`
- macOS: `.app` / `.dmg` under `src-tauri/target/release/bundle/`

A ready-to-share Windows build is kept in `release/`: an MSI installer and a
portable ZIP. `release/BUILD-NOTES.txt` covers requirements, the unsigned-app
warning, and how to rebuild.

## Preview the UI in a browser

The frontend talks to Rust through `src/lib/bridge.ts`. Outside Tauri it falls
back to demo data, so you can iterate on the visuals with just Vite:

```bash
npm run dev
```

- `http://localhost:1420/` shows the collapsed pill.
- `http://localhost:1420/?open` opens the card straight away.

## macOS notes

The macOS code path is cfg-gated and needs a real Mac (or CI runner) to
verify. Before shipping:

1. Build and run `npm run tauri dev` on macOS.
2. Allow Crest in **System Settings → Privacy & Security → Automation** so it
   can read/control Spotify and Music.
3. Check the default offset (`offsetY: 28`) against the menu bar and notch. It
   is adjustable in Settings; the window is positioned in `place_window` in
   `src-tauri/src/lib.rs`.
4. Confirm clipboard image capture and PNG drag-out from the Clips tab (arboard
   reads `NSPasteboard`; drag-out uses the WebView’s file payload).
5. Launch at login writes a LaunchAgent at
   `~/Library/LaunchAgents/com.saatwik.crest.plist`.

Windows autostart writes `HKCU\Software\Microsoft\Windows\CurrentVersion\Run\Crest`.

## Project layout

```
src/
  App.tsx              island state, pointer/hover timers, hit-rect reporting
  components/          Pill, Card, NowPanel, LyricsView, ClipboardPanel,
                       SystemPanel, NotePanel, SettingsPanel
  lib/bridge.ts        Tauri commands/events + browser mock data
  lib/lyrics.ts        LRCLIB lookup, LRC parsing, demo lyrics
  lib/format.ts        clock, uptime, bytes, themes and formatting helpers
src-tauri/
  src/lib.rs           commands, window placement, setup
  src/hover.rs         cursor poll -> set_ignore_cursor_events, drag guard
  src/clipboard.rs     image clipboard watcher, pinboard files, copy/delete
  src/settings.rs      persisted settings, note, autostart
  src/system.rs        sysinfo + battery
  src/media/           now-playing, seek and controls (windows.rs / macos.rs)
  src/tray.rs          tray menu
```

## Design

One accent colour on near-black glass, a single honest clock, and no chrome.
Crest intentionally has no always-on widgets, no accounts and no telemetry.
Glass treatments are CSS layers (tint, sheen, rim, and an optional acrylic
grain) over the accent theme; blur is adjustable from 0–40 px. The only network
request it makes is a lyrics lookup to [LRCLIB](https://lrclib.net) using the
current track’s title, artist, album and duration. Turn **Show lyrics** off in
Settings to keep Crest fully offline.

## License

MIT.
