import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Card } from "./components/Card";
import { CommandPalette } from "./components/CommandPalette";
import { Pill } from "./components/Pill";
import * as bridge from "./lib/bridge";
import { formatClock, islandGeometry, themeValue } from "./lib/format";
import { demoLyrics, fetchLyrics, type LyricsState } from "./lib/lyrics";
import type { Clip, NowPlaying, Settings, Stats, Tab } from "./lib/types";
import "./App.css";

const TOP = 6;
const HOVER_DELAY = 80;
const HOLD_DELAY = 1500;
const CLOSE_DELAY = 260;

const trackKeyOf = (playing: NowPlaying) =>
  `${playing.title}\u001f${playing.artist}`;

export default function App() {
  const [settings, setSettings] = useState<Settings>(bridge.defaultSettings);
  const [stats, setStats] = useState<Stats>(bridge.demoStats);
  const [playing, setPlaying] = useState<NowPlaying>(bridge.demoPlaying);
  const [lyrics, setLyrics] = useState<LyricsState>({ status: "idle" });
  const [note, setNote] = useState(bridge.demoNote);
  const [saved, setSaved] = useState(true);
  const [clips, setClips] = useState<Clip[]>([]);
  const [clipsLoading, setClipsLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("now");
  const [expanded, setExpanded] = useState(
    () =>
      !bridge.isTauri &&
      new URLSearchParams(window.location.search).has("open"),
  );
  const [arming, setArming] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [beat, setBeat] = useState(() => Date.now());
  const [paletteOpen, setPaletteOpen] = useState(false);

  const expandedRef = useRef(expanded);
  const settingsRef = useRef(settings);
  const draggingRef = useRef(false);
  const holdOpenUntil = useRef(0);
  const playingRef = useRef(playing);
  // Playback position is anchored locally and advanced by the beat clock. The
  // media app only updates its own timeline every second or so, so re-anchoring
  // on every poll would make the bar and lyrics stutter. Re-sync only when the
  // track changes, play state flips, or the reported position drifts.
  const syncRef = useRef({
    key: "",
    position: 0,
    at: Date.now(),
    playing: false,
    reported: 0,
  });
  // Optimistic controls: hold the state the user just asked for until the
  // media app catches up, so the 300 ms poll cannot flip it back.
  const controlGuard = useRef<{
    action: "toggle" | "next" | "prev";
    key: string;
    playing: boolean;
    position: number;
    at: number;
    until: number;
  } | null>(null);
  // Media apps report their timeline a beat late; keep the position the user
  // dropped for a moment so the bar does not snap backwards after a seek.
  const seekGuard = useRef<{
    key: string;
    position: number;
    at: number;
    until: number;
  } | null>(null);
  const openTimer = useRef<number | null>(null);
  const closeTimer = useRef<number | null>(null);
  const dragTimer = useRef<number | null>(null);
  const settingsTimer = useRef<number | null>(null);
  const settingsSave = useRef<Promise<void>>(Promise.resolve());
  const lastSavedNote = useRef<string | null>(null);

  expandedRef.current = expanded;
  settingsRef.current = settings;
  playingRef.current = playing;
  const geometry = islandGeometry(settings.size);

  const clearOpenTimer = () => {
    if (openTimer.current !== null) {
      window.clearTimeout(openTimer.current);
      openTimer.current = null;
    }
  };

  const clearCloseTimer = () => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const onPointerIn = useCallback(() => {
    clearCloseTimer();
    holdOpenUntil.current = 0;
    if (draggingRef.current) return;

    const { trigger } = settingsRef.current;
    if (expandedRef.current || trigger === "click") {
      setArming(false);
      return;
    }

    clearOpenTimer();
    const delay = trigger === "hold" ? HOLD_DELAY : HOVER_DELAY;
    if (trigger === "hold") setArming(true);
    openTimer.current = window.setTimeout(() => {
      setExpanded(true);
      setArming(false);
      openTimer.current = null;
    }, delay);
  }, []);

  const onPointerOut = useCallback(() => {
    clearOpenTimer();
    setArming(false);
    if (draggingRef.current || !expandedRef.current) return;
    // Opened from the tray: the cursor is nowhere near the island, so give the
    // user a moment to move over before the pointer-out timer can close it.
    if (Date.now() < holdOpenUntil.current) return;
    clearCloseTimer();
    closeTimer.current = window.setTimeout(() => {
      setExpanded(false);
      closeTimer.current = null;
    }, CLOSE_DELAY);
  }, []);

  const pointerInRef = useRef(onPointerIn);
  const pointerOutRef = useRef(onPointerOut);
  pointerInRef.current = onPointerIn;
  pointerOutRef.current = onPointerOut;

  // Anchor the local timeline: keep our own clock while it still agrees with
  // the media app, and jump only when the track, play state or position drifts.
  // Players publish their timeline in coarse, late bursts (Spotify can sit on
  // the same value for seconds), so its value is not "the position right now".
  // Trust the local clock, correct forward when we fall behind, and treat the
  // reported timeline moving backwards as a real seek or restart.
  const anchorPosition = useCallback((next: NowPlaying, stamp: number) => {
    const sync = syncRef.current;
    const key = trackKeyOf(next);
    const same = next.active && sync.key === key;
    const predicted =
      sync.position + (sync.playing ? Math.max(0, stamp - sync.at) / 1000 : 0);
    const drift = next.position - predicted;
    const seek = seekGuard.current;
    const seeking = seek !== null && stamp < seek.until;
    const restarted =
      same &&
      Number.isFinite(sync.reported) &&
      next.position < sync.reported - 1;

    if (
      !seeking &&
      (!same ||
        next.playing !== sync.playing ||
        restarted ||
        drift > 0.75 ||
        drift < -12)
    ) {
      syncRef.current = {
        key,
        position: next.position,
        at: stamp,
        playing: next.playing,
        reported: next.position,
      };
      return;
    }
    sync.reported = next.position;
  }, []);

  useEffect(() => {
    let alive = true;
    Promise.all([
      bridge.fetchSettings(),
      bridge.fetchStats(),
      bridge.fetchNowPlaying(),
      bridge.fetchNote(),
      bridge.fetchClips(),
    ])
      .then(async ([nextSettings, nextStats, nextPlaying, nextNote, nextClips]) => {
        if (!alive) return;
        setSettings(nextSettings);
        setStats(nextStats);
        setPlaying(nextPlaying);
        anchorPosition(nextPlaying, Date.now());
        setBeat(Date.now());
        setNote(nextNote);
        setSaved(true);
        setClips(nextClips);
        setClipsLoading(false);

        // The cursor may already be resting on the island before this webview
        // is ready, in which case the native pointer event has come and gone.
        if (nextSettings.trigger !== "click") {
          const inside = await bridge.pointerInside().catch(() => false);
          if (alive && inside) pointerInRef.current();
        }
      })
      .catch((error) => {
        console.error("crest: failed to load", error);
        setClipsLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // A 1 s clock tick is too coarse for lyrics and the progress bar, so while
  // the card is open and music is playing advance the local position ~5x/s.
  // Reduced from 120ms (8Hz) to 200ms (5Hz) - saves significant CPU/memory.
  useEffect(() => {
    if (!expanded || !playing.playing) return;
    const timer = window.setInterval(() => setBeat(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, [expanded, playing.playing]);

  useEffect(() => {
    const unsubs: Array<() => void> = [];
    let disposed = false;
    const add = (promise: Promise<() => void>) => {
      promise
        .then((unlisten) => {
          // A StrictMode remount can dispose this effect before listen()
          // resolves; drop the listener instead of leaking a duplicate.
          if (disposed) unlisten();
          else unsubs.push(unlisten);
        })
        .catch(console.error);
    };

    add(bridge.subscribe<Stats>("crest:stats", setStats));
    add(
      bridge.subscribe<NowPlaying>("crest:now-playing", (next) => {
        const stamp = Date.now();
        const guard = controlGuard.current;
        let view = next;

        if (guard) {
          const sameTrack = next.active && trackKeyOf(next) === guard.key;
          if (sameTrack && stamp < guard.until) {
            if (guard.action === "toggle") {
              if (next.playing !== guard.playing) {
                // The media app has not caught up yet: keep the state the
                // user just asked for instead of flipping the icon back.
                view = { ...next, playing: guard.playing };
              } else {
                controlGuard.current = null;
              }
            } else {
              // Next/previous: hold the card steady until the new track lands.
              return;
            }
          } else {
            controlGuard.current = null;
          }
        }

        const seek = seekGuard.current;
        if (
          seek &&
          stamp < seek.until &&
          view.active &&
          trackKeyOf(view) === seek.key
        ) {
          const advanced =
            seek.position +
            (view.playing ? Math.max(0, stamp - seek.at) / 1000 : 0);
          view = {
            ...view,
            position:
              view.duration > 0
                ? Math.min(advanced, view.duration)
                : advanced,
          };
        } else if (seek) {
          seekGuard.current = null;
        }

        setPlaying(view);
        anchorPosition(view, stamp);
        setBeat(stamp);
        setNow(new Date(stamp));
      }),
    );
    add(bridge.subscribe<Clip[]>("crest:clipboard", setClips));
    add(
      bridge.subscribe<void>("crest:open", () => {
        holdOpenUntil.current = Date.now() + 1_800;
        setExpanded(true);
      }),
    );
    add(bridge.subscribe<void>("crest:pointer-in", () => pointerInRef.current()));
    add(
      bridge.subscribe<void>("crest:pointer-out", () => pointerOutRef.current()),
    );

    return () => {
      disposed = true;
      unsubs.forEach((unlisten) => unlisten());
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (paletteOpen) {
          setPaletteOpen(false);
        } else {
          setExpanded(false);
        }
      }
      // Cmd+K / Ctrl+K to open command palette
      if ((event.metaKey || event.ctrlKey) && event.key === "k") {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paletteOpen]);

  useLayoutEffect(() => {
    const report = () => {
      const box = expanded ? geometry.card : geometry.pill;
      bridge
        .reportHitRect({
          x: (window.innerWidth - box.w) / 2,
          y: TOP,
          w: box.w,
          h: box.h,
        })
        .catch(() => {});
    };
    report();
    window.addEventListener("resize", report);
    return () => window.removeEventListener("resize", report);
  }, [expanded, geometry.card, geometry.pill]);

  useEffect(() => {
    if (!bridge.isTauri) return;
    if (lastSavedNote.current === null) {
      lastSavedNote.current = note;
      return;
    }
    if (note === lastSavedNote.current) return;

    setSaved(false);
    const timer = window.setTimeout(() => {
      bridge
        .persistNote(note)
        .then(() => {
          lastSavedNote.current = note;
          setSaved(true);
        })
        .catch((error) => {
          console.error("crest: could not save note", error);
          setSaved(false);
        });
    }, 650);

    return () => window.clearTimeout(timer);
  }, [note]);

  const refreshClips = useCallback(() => {
    bridge
      .fetchClips()
      .then(setClips)
      .catch((error) => console.error("crest: could not load clipboard", error))
      .finally(() => setClipsLoading(false));
  }, []);

  useEffect(() => {
    if (tab === "clipboard") refreshClips();
  }, [tab, refreshClips]);

  useEffect(() => {
    if (!playing.active || !settings.showLyrics) {
      setLyrics({ status: "none" });
      return;
    }

    setLyrics({ status: "loading" });

    if (!bridge.isTauri) {
      const timer = window.setTimeout(
        () => setLyrics({ status: "ready", ...demoLyrics }),
        420,
      );
      return () => window.clearTimeout(timer);
    }

    let alive = true;
    const timer = window.setTimeout(() => {
      fetchLyrics({
        title: playing.title,
        artist: playing.artist,
        album: playing.album,
        duration: playing.duration,
      })
        .then((result) => {
          if (!alive) return;
          if (!result) {
            setLyrics({ status: "none" });
          } else if (
            result.synced.length === 0 &&
            result.plain.length === 0
          ) {
            setLyrics({ status: "none", instrumental: result.instrumental });
          } else {
            setLyrics({ status: "ready", ...result });
          }
        })
        .catch(() => {
          if (alive) setLyrics({ status: "none" });
        });
    }, 240);

    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [
    playing.active,
    playing.title,
    playing.artist,
    playing.album,
    playing.duration,
    settings.showLyrics,
  ]);

  const patchSettings = useCallback((patch: Partial<Settings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettings(next);
    // Sliders fire continuously; batch the disk write so a drag does not save
    // dozens of times, while still keeping the UI instant.
    if (settingsTimer.current !== null) {
      window.clearTimeout(settingsTimer.current);
    }
    settingsTimer.current = window.setTimeout(() => {
      settingsTimer.current = null;
      // One save at a time, and always read the latest settings when the save
      // actually runs: two quick clicks must never land on disk out of order.
      settingsSave.current = settingsSave.current
        .then(() => bridge.persistSettings(settingsRef.current))
        .catch((error) =>
          console.error("crest: could not save settings", error),
        );
    }, 160);
  }, []);

  useEffect(() => {
    return () => {
      if (settingsTimer.current === null) return;
      window.clearTimeout(settingsTimer.current);
      settingsTimer.current = null;
      settingsSave.current = settingsSave.current
        .then(() => bridge.persistSettings(settingsRef.current))
        .catch(() => {});
    };
  }, []);

  const sync = syncRef.current;
  const elapsed = playing.playing
    ? Math.max(0, (beat - sync.at) / 1000)
    : 0;
  const rawPosition = sync.position + elapsed;
  const position =
    playing.duration > 0
      ? Math.min(playing.duration, rawPosition)
      : rawPosition;
  const positionRef = useRef(position);
  positionRef.current = position;

  const handleControl = useCallback(
    (action: "toggle" | "next" | "prev") => {
      const stamp = Date.now();
      const current = playingRef.current;

      if (action === "toggle") {
        const nextPlaying = !current.playing;
        controlGuard.current = {
          action,
          key: trackKeyOf(current),
          playing: nextPlaying,
          position: positionRef.current,
          at: stamp,
          until: stamp + 1_500,
        };
        syncRef.current = {
          key: trackKeyOf(current),
          position: positionRef.current,
          at: stamp,
          playing: nextPlaying,
          reported: Number.NaN,
        };
        setBeat(stamp);
        setPlaying({
          ...current,
          playing: nextPlaying,
          position: positionRef.current,
        });
      } else {
        controlGuard.current = {
          action,
          key: trackKeyOf(current),
          playing: current.playing,
          position: positionRef.current,
          at: stamp,
          until: stamp + 1_200,
        };
      }

      if (!bridge.isTauri) return;
      bridge
        .mediaControl(action)
        .catch((error) => console.error("crest: media command failed", error));
    },
    [],
  );

  const handleSeek = useCallback((seconds: number) => {
    const target = Math.max(0, seconds);
    const stamp = Date.now();
    seekGuard.current = {
      key: trackKeyOf(playingRef.current),
      position: target,
      at: stamp,
      until: stamp + 1_400,
    };
    syncRef.current = {
      key: trackKeyOf(playingRef.current),
      position: target,
      at: stamp,
      playing: playingRef.current.playing,
      reported: Number.NaN,
    };
    setBeat(stamp);
    setPlaying((current) => ({ ...current, position: target }));
    if (!bridge.isTauri) return;
    bridge
      .mediaSeek(target)
      .catch((error) => console.error("crest: seek failed", error));
  }, []);

  const handleClipDragging = useCallback((active: boolean) => {
    draggingRef.current = active;
    if (dragTimer.current !== null) {
      window.clearTimeout(dragTimer.current);
      dragTimer.current = null;
    }

    if (active) {
      clearCloseTimer();
      // If the webview never sends dragend, let the island close normally.
      dragTimer.current = window.setTimeout(() => {
        draggingRef.current = false;
        dragTimer.current = null;
        bridge.setDragging(false).catch(() => {});
      }, 8_000);
    }
  }, []);

  const handleCopyClip = useCallback(async (id: string) => {
    await bridge.copyClip(id);
  }, []);

  const handleDeleteClip = useCallback(async (id: string) => {
    await bridge.deleteClip(id);
    setClips((current) => current.filter((clip) => clip.id !== id));
  }, []);

  const handleClearClips = useCallback(async () => {
    await bridge.clearClips();
    setClips([]);
  }, []);

  const handleHide = useCallback(() => {
    bridge.hideIsland().catch(console.error);
  }, []);

  const handleQuit = useCallback(() => {
    bridge.quitCrest().catch(console.error);
  }, []);

  const clock = formatClock(now, settings.use24h, settings.showSeconds);

  return (
    <div
      className={`stage ${bridge.isTauri ? "native" : "preview"}`}
      data-theme={settings.theme}
      data-size={settings.size}
      data-glass={settings.glass}
      style={
        {
          "--accent": themeValue(settings.theme).accent,
          "--blur": `${Math.max(0, Math.min(40, settings.blur))}px`,
          "--frost": (Math.max(0, Math.min(40, settings.blur)) / 40).toFixed(2),
          "--pill-w": `${geometry.pill.w}px`,
          "--pill-h": `${geometry.pill.h}px`,
          "--card-w": `${geometry.card.w}px`,
          "--card-h": `${geometry.card.h}px`,
          "--card-radius": `${geometry.radius}px`,
        } as React.CSSProperties
      }
    >
      {!bridge.isTauri && <div className="demo-wallpaper" aria-hidden="true" />}

      <div
        className={`island ${expanded ? "open" : ""} ${arming ? "arming" : ""}`}
        onMouseEnter={onPointerIn}
        onMouseLeave={onPointerOut}
      >
        <Pill
          clock={clock}
          playing={playing}
          battery={stats.battery}
          charging={stats.charging}
          showBattery={settings.showBattery}
          onOpen={() => {
            setArming(false);
            setExpanded(true);
          }}
        />

        <Card
          settings={settings}
          stats={stats}
          playing={playing}
          position={position}
          now={now}
          note={note}
          saved={saved}
          tab={tab}
          lyrics={lyrics}
          clips={clips}
          clipsLoading={clipsLoading}
          onTab={setTab}
          onChangeSettings={patchSettings}
          onNote={setNote}
          onControl={handleControl}
          onSeek={handleSeek}
          onHide={handleHide}
          onQuit={handleQuit}
          onCopyClip={handleCopyClip}
          onDeleteClip={handleDeleteClip}
          onClearClips={handleClearClips}
          onRefreshClips={refreshClips}
          onClipDragging={handleClipDragging}
        />
      </div>
      <CommandPalette
        isOpen={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        playing={playing}
        clips={clips}
        onTab={setTab}
        onControl={handleControl}
        onSeek={handleSeek}
        onHide={handleHide}
        onQuit={handleQuit}
        settings={settings}
        onChangeSettings={patchSettings}
      />
    </div>
  );
}
