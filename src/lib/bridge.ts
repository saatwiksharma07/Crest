import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { Clip, HitRect, NowPlaying, Settings, Stats } from "./types";

export const isTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export const defaultSettings: Settings = {
  trigger: "hover",
  size: "small",
  use24h: true,
  showSeconds: false,
  launchAtLogin: true,  // Auto-start on login
  theme: "ember",
  glass: "classic",
  blur: 22,
  align: "center",
  offsetX: 0,
  offsetY: 6,
  showBattery: true,
  showLyrics: true,
};

export const demoStats: Stats = {
  cpu: 14,
  memoryUsed: 6.4 * 1024 ** 3,
  memoryTotal: 16 * 1024 ** 3,
  uptimeSecs: 93_840,
  battery: 82,
  charging: false,
  os: "windows",
  volume: 60,
  brightness: 70,
  gpuName: "NVIDIA GeForce RTX 4080",
  gpuUsage: 23,
  gpuMemoryUsed: 8 * 1024 ** 3,
  gpuMemoryTotal: 16 * 1024 ** 3,
  netDown: 2.4 * 1024 ** 2,
  netUp: 512 * 1024,
};

const demoArt = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#1d3446"/><stop offset="1" stop-color="#c98a4b"/></linearGradient></defs><rect width="96" height="96" fill="url(#a)"/><circle cx="48" cy="48" r="26" fill="rgba(8,10,14,.6)"/><circle cx="48" cy="48" r="7" fill="#f3d9b6"/><circle cx="48" cy="48" r="2" fill="#1a1c20"/></svg>`,
)}`;

export const demoPlaying: NowPlaying = {
  active: true,
  title: "Holocene",
  artist: "Bon Iver",
  album: "Bon Iver, Bon Iver",
  app: "Spotify",
  playing: true,
  position: 42,
  duration: 218,
  artwork: demoArt,
  canSeek: true,
};

export const demoNote = `Crest v0.1

- hover the pill -> card
- clicks pass through when closed
- now playing / lyrics / system
- screenshots pin to the clipboard tab
- theme + position in settings`;

const shot = (from: string, to: string, label: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="640" height="400" fill="url(#g)"/><rect x="64" y="64" width="512" height="272" rx="18" fill="rgba(8,10,14,.5)"/><text x="96" y="150" fill="#fff" font-family="system-ui" font-size="26" font-weight="600">${label}</text><text x="96" y="186" fill="rgba(255,255,255,.65)" font-family="system-ui" font-size="15">A pinned screenshot preview</text></svg>`,
  )}`;

export const demoClips: Clip[] = [
  { id: "clip-3", path: shot("#2b5876", "#4e4376", "Dashboard"), created: Date.now() - 40_000, width: 640, height: 400 },
  { id: "clip-2", path: shot("#114357", "#f29492", "Design notes"), created: Date.now() - 22 * 60_000, width: 640, height: 400 },
  { id: "clip-1", path: shot("#232526", "#414345", "Chart"), created: Date.now() - 3 * 3_600_000, width: 640, height: 400 },
];

export async function pointerInside(): Promise<boolean> {
  return isTauri ? invoke<boolean>("pointer_inside") : false;
}

export async function fetchSettings(): Promise<Settings> {
  return isTauri ? invoke<Settings>("get_settings") : defaultSettings;
}

export async function fetchStats(): Promise<Stats> {
  return isTauri ? invoke<Stats>("get_stats") : demoStats;
}

export async function fetchNowPlaying(): Promise<NowPlaying> {
  return isTauri ? invoke<NowPlaying>("get_now_playing") : demoPlaying;
}

export async function fetchNote(): Promise<string> {
  return isTauri ? invoke<string>("get_note") : demoNote;
}

export async function persistSettings(settings: Settings): Promise<void> {
  if (isTauri) await invoke("update_settings", { settings });
}

export async function persistNote(text: string): Promise<void> {
  if (isTauri) await invoke("save_note", { text });
}

export async function reportHitRect(rect: HitRect): Promise<void> {
  if (isTauri) await invoke("set_hit_rect", { rect });
}

export async function setDragging(active: boolean): Promise<void> {
  if (isTauri) await invoke("set_dragging", { active });
}

export async function mediaControl(
  action: "toggle" | "next" | "prev",
): Promise<void> {
  if (isTauri) await invoke("media_control", { action });
}

export async function mediaSeek(position: number): Promise<void> {
  if (isTauri) await invoke("media_seek", { position });
}

export async function fetchClips(): Promise<Clip[]> {
  return isTauri ? invoke<Clip[]>("list_clips") : demoClips;
}

export async function fetchVolume(): Promise<number> {
  return isTauri ? invoke<number>("system_volume_get") : (demoStats.volume ?? 0);
}

export async function setVolume(level: number): Promise<void> {
  if (isTauri) await invoke("system_volume_set", { level });
}

export async function fetchBrightness(): Promise<number> {
  return isTauri ? invoke<number>("system_brightness_get") : (demoStats.brightness ?? 0);
}

export async function setBrightness(level: number): Promise<void> {
  if (isTauri) await invoke("system_brightness_set", { level });
}

export async function copyClip(id: string): Promise<void> {
  if (isTauri) await invoke("copy_clip", { id });
}

export async function deleteClip(id: string): Promise<void> {
  if (isTauri) await invoke("delete_clip", { id });
}

export async function clearClips(): Promise<void> {
  if (isTauri) await invoke("clear_clips");
}

export function assetUrl(path: string): string {
  return isTauri ? convertFileSrc(path) : path;
}

export async function hideIsland(): Promise<void> {
  if (isTauri) await invoke("hide_island");
}

export async function quitCrest(): Promise<void> {
  if (isTauri) await invoke("quit_app");
}

export async function powerSleep(): Promise<void> {
  if (isTauri) await invoke("power_sleep");
}

export async function powerRestart(): Promise<void> {
  if (isTauri) await invoke("power_restart");
}

export async function powerShutdown(): Promise<void> {
  if (isTauri) await invoke("power_shutdown");
}

export async function subscribe<T>(
  name: string,
  handler: (payload: T) => void,
): Promise<UnlistenFn> {
  if (!isTauri) return () => {};
  return listen<T>(name, (event) => handler(event.payload));
}
