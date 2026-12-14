export interface Theme {
  label: string;
  accent: string;
  surface: string;
}

export const themes: Record<string, Theme> = {
  ember: {
    label: "Ember",
    accent: "#ffb45f",
    surface: "rgba(12, 15, 20, 0.88)",
  },
  grove: {
    label: "Grove",
    accent: "#8fe3b0",
    surface: "rgba(9, 18, 14, 0.88)",
  },
  tide: {
    label: "Tide",
    accent: "#7dd3fc",
    surface: "rgba(8, 16, 24, 0.89)",
  },
  slate: {
    label: "Slate",
    accent: "#d7dde6",
    surface: "rgba(16, 18, 23, 0.89)",
  },
};

export function themeValue(name: string): Theme {
  return themes[name] ?? themes.ember;
}

export interface IslandGeometry {
  pill: { w: number; h: number };
  card: { w: number; h: number };
  radius: number;
}

/// Kept in sync with the --pill-w / --card-w variables in App.css.
export const islandSizes: Record<string, IslandGeometry> = {
  small: {
    pill: { w: 252, h: 36 },
    card: { w: 420, h: 392 },
    radius: 26,
  },
  medium: {
    pill: { w: 300, h: 41 },
    card: { w: 468, h: 426 },
    radius: 28,
  },
  large: {
    pill: { w: 352, h: 46 },
    card: { w: 516, h: 452 },
    radius: 30,
  },
};

export function islandGeometry(size: string): IslandGeometry {
  return islandSizes[size] ?? islandSizes.small;
}

export interface GlassOption {
  label: string;
  hint: string;
}

export const glasses: Record<string, GlassOption> = {
  classic: { label: "Classic", hint: "Deep tinted glass" },
  liquid: { label: "Liquid", hint: "Clear glass with liquid highlights" },
  candy: { label: "Candy", hint: "Glossy accent tint with a soft glow" },
  acrylic: { label: "Acrylic", hint: "Soft frost with fine grain" },
};

const pad = (value: number) => String(value).padStart(2, "0");

export function formatClock(date: Date, use24h: boolean, seconds: boolean): string {
  const mins = pad(date.getMinutes());
  const secs = seconds ? `:${pad(date.getSeconds())}` : "";
  if (use24h) return `${pad(date.getHours())}:${mins}${secs}`;
  const suffix = date.getHours() >= 12 ? "PM" : "AM";
  const hour = date.getHours() % 12 || 12;
  return `${hour}:${mins}${secs} ${suffix}`;
}

export function formatDate(date: Date): string {
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function formatClockTime(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return "0:00";
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${minutes}:${pad(seconds)}`;
}

export function formatUptime(totalSeconds: number): string {
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export function formatGB(bytes: number): string {
  if (!bytes) return "0 GB";
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
}

export function osLabel(os: string): string {
  if (os === "windows") return "Windows";
  if (os === "macos") return "macOS";
  return os || "Desktop";
}

export function formatAgo(created: number): string {
  if (!created) return "";
  const seconds = Math.max(0, Math.round((Date.now() - created) / 1000));
  if (seconds < 45) return "just now";
  if (seconds < 3_600) return `${Math.round(seconds / 60)}m ago`;
  if (seconds < 86_400) return `${Math.round(seconds / 3_600)}h ago`;
  return `${Math.round(seconds / 86_400)}d ago`;
}
