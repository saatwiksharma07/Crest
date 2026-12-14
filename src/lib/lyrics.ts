export interface LyricLine {
  time: number | null;
  text: string;
}

export interface LyricsData {
  synced: LyricLine[];
  plain: string[];
  instrumental: boolean;
}

export type LyricsState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "none"; instrumental?: boolean }
  | ({ status: "ready" } & LyricsData);

interface LrclibResult {
  trackName?: string;
  artistName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

interface TrackQuery {
  title: string;
  artist: string;
  album: string;
  duration: number;
}

export const demoLyrics: LyricsData = {
  instrumental: false,
  plain: [],
  synced: [
    { time: 26, text: "This is where the lyrics settle in" },
    { time: 32, text: "one line at a time, quiet and close" },
    { time: 38, text: "the current line lifts into the accent" },
    { time: 44, text: "and the ones before it fall gently back" },
    { time: 50, text: "drag the bar to move through the song" },
    { time: 56, text: "or let it run while you work" },
  ],
};

const cache = new Map<string, Promise<LyricsData | null>>();

const clean = (value: string) =>
  value
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, "")
    .replace(/\s+/g, " ")
    .trim();

function parseLrc(raw: string): LyricLine[] {
  const lines: LyricLine[] = [];

  for (const rawLine of raw.split(/\r?\n/)) {
    const stamps = [...rawLine.matchAll(/\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g)];
    if (stamps.length === 0) continue;

    const text = rawLine.replace(/\[[^\]]*\]/g, "").trim();
    if (!text) continue;

    for (const stamp of stamps) {
      const minutes = Number(stamp[1]);
      const seconds = Number(stamp[2]);
      const fraction = stamp[3] ? Number(`0.${stamp[3].padEnd(2, "0")}`) : 0;
      lines.push({ time: minutes * 60 + seconds + fraction, text });
    }
  }

  return lines.sort((a, b) => (a.time ?? 0) - (b.time ?? 0));
}

function toData(result: LrclibResult | null | undefined): LyricsData | null {
  if (!result) return null;

  const synced = result.syncedLyrics ? parseLrc(result.syncedLyrics) : [];
  const plain = (result.plainLyrics ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (synced.length === 0 && plain.length === 0) {
    return { synced: [], plain: [], instrumental: Boolean(result.instrumental) };
  }
  return { synced, plain, instrumental: false };
}

function score(result: LrclibResult, query: TrackQuery): number {
  let value = 0;
  if (result.syncedLyrics) value += 40;
  else if (result.plainLyrics) value += 10;
  if (clean(result.trackName ?? "") === clean(query.title)) value += 25;
  if (clean(result.artistName ?? "") === clean(query.artist)) value += 20;
  if (result.duration && query.duration > 0) {
    const diff = Math.abs(result.duration - query.duration);
    if (diff < 3) value += 15;
    else if (diff < 10) value += 5;
  }
  return value;
}

async function request(url: string, signal: AbortSignal): Promise<LrclibResult | null> {
  const response = await fetch(url, { signal });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`lyrics: ${response.status}`);
  return (await response.json()) as LrclibResult;
}

async function lookup(query: TrackQuery, signal: AbortSignal): Promise<LyricsData | null> {
  const params = new URLSearchParams({
    track_name: query.title,
    artist_name: query.artist,
  });
  if (query.album) params.set("album_name", query.album);
  if (query.duration > 0) params.set("duration", String(Math.round(query.duration)));

  const exact = await request(`https://lrclib.net/api/get?${params}`, signal);
  if (exact) {
    const data = toData(exact);
    if (data && (data.synced.length > 0 || data.plain.length > 0)) return data;
  }

  const simple = new URLSearchParams({ track_name: query.title });
  if (query.artist) simple.set("artist_name", query.artist);
  const response = await fetch(`https://lrclib.net/api/search?${simple}`, { signal });
  if (!response.ok) return null;
  const results = (await response.json()) as LrclibResult[];
  const best = results
    .map((result) => ({ result, value: score(result, query) }))
    .sort((a, b) => b.value - a.value)[0];
  if (!best || best.value < 20) return null;

  const data = toData(best.result);
  if (!data || (data.synced.length === 0 && data.plain.length === 0 && !data.instrumental)) {
    return null;
  }
  return data;
}

export function fetchLyrics(query: TrackQuery): Promise<LyricsData | null> {
  const key = [
    clean(query.title),
    clean(query.artist),
    clean(query.album),
    Math.round(query.duration / 5) * 5,
  ].join("|");

  const existing = cache.get(key);
  if (existing) return existing;

  const promise = (async () => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8_000);
    try {
      return await lookup(query, controller.signal);
    } catch {
      return null;
    } finally {
      window.clearTimeout(timeout);
    }
  })();

  cache.set(key, promise);
  return promise;
}
