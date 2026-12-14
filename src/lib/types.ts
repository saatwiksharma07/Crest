export type Tab = "now" | "system" | "note" | "clipboard" | "settings";

export interface HitRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Align = "left" | "center" | "right";
export type Trigger = "hover" | "click" | "hold";
export type IslandSize = "small" | "medium" | "large";
export type Glass = "classic" | "liquid" | "candy" | "acrylic";

export interface Settings {
  trigger: Trigger;
  size: IslandSize;
  use24h: boolean;
  showSeconds: boolean;
  launchAtLogin: boolean;
  theme: string;
  glass: Glass;
  blur: number;
  align: Align;
  offsetX: number;
  offsetY: number;
  showBattery: boolean;
  showLyrics: boolean;
}

export interface Stats {
  cpu: number;
  memoryUsed: number;
  memoryTotal: number;
  uptimeSecs: number;
  battery: number | null;
  charging: boolean;
  os: string;
  volume: number | null;
  brightness: number | null;
  gpuName: string | null;
  gpuUsage: number | null;
  gpuMemoryUsed: number | null;
  gpuMemoryTotal: number | null;
  netDown: number | null;
  netUp: number | null;
}

export interface NowPlaying {
  active: boolean;
  title: string;
  artist: string;
  album: string;
  app: string;
  playing: boolean;
  position: number;
  duration: number;
  artwork: string | null;
  canSeek: boolean;
}

export interface Clip {
  id: string;
  path: string;
  created: number;
  width: number;
  height: number;
}
