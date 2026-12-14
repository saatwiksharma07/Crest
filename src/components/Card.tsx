import {
  Activity,
  ClipboardCopy,
  Music2,
  NotebookPen,
  Settings2,
  Volume2,
  Sun,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatClock, formatDate, osLabel } from "../lib/format";
import type { LyricsState } from "../lib/lyrics";
import type {
  Clip,
  NowPlaying,
  Settings,
  Stats,
  Tab,
} from "../lib/types";
import { setBrightness, setVolume } from "../lib/bridge";
import { ClipboardPanel } from "./ClipboardPanel";
import { CrestMark } from "./CrestMark";
import { NotePanel } from "./NotePanel";
import { NowPanel } from "./NowPanel";
import { SettingsPanel } from "./SettingsPanel";
import { SystemPanel } from "./SystemPanel";
import { VolumeBrightnessPanel } from "./VolumeBrightnessPanel";

interface CardProps {
  settings: Settings;
  stats: Stats;
  playing: NowPlaying;
  position: number;
  now: Date;
  note: string;
  saved: boolean;
  tab: Tab;
  lyrics: LyricsState;
  clips: Clip[];
  clipsLoading: boolean;
  onTab: (tab: Tab) => void;
  onChangeSettings: (patch: Partial<Settings>) => void;
  onNote: (value: string) => void;
  onControl: (action: "toggle" | "next" | "prev") => void;
  onSeek: (seconds: number) => void;
  onHide: () => void;
  onQuit: () => void;
  onCopyClip: (id: string) => Promise<void>;
  onDeleteClip: (id: string) => Promise<void>;
  onClearClips: () => Promise<void>;
  onRefreshClips: () => void;
  onClipDragging: (active: boolean) => void;
}

const tabs: Array<{ id: Tab; label: string; icon: typeof Music2 }> = [
  { id: "now", label: "Now", icon: Music2 },
  { id: "system", label: "System", icon: Activity },
  { id: "note", label: "Note", icon: NotebookPen },
  { id: "clipboard", label: "Clips", icon: ClipboardCopy },
];

export function Card({
  settings,
  stats,
  playing,
  position,
  now,
  note,
  saved,
  tab,
  lyrics,
  clips,
  clipsLoading,
  onTab,
  onChangeSettings,
  onNote,
  onControl,
  onSeek,
  onHide,
  onQuit,
  onCopyClip,
  onDeleteClip,
  onClearClips,
  onRefreshClips,
  onClipDragging,
}: CardProps) {
  const [vbOpen, setVbOpen] = useState(false);
  const vbPopoverRef = useRef<HTMLDivElement>(null);
  const vbButtonRef = useRef<HTMLButtonElement>(null);
  const scroll = tab === "settings" || tab === "clipboard";
  const reopen =
    settings.trigger === "click"
      ? "click the pill to reopen"
      : settings.trigger === "hold"
        ? "rest to reopen"
        : "hover to reopen";

  // Volume & Brightness state
  const [volume, setVolumeState] = useState<number | null>(stats.volume);
  const [brightness, setBrightnessState] = useState<number | null>(stats.brightness);
  const volumeDrag = useRef(false);
  const brightnessDrag = useRef(false);
  const volumeTouched = useRef(0);
  const brightnessTouched = useRef(0);

  const clampLevel = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

  interface Sender { next: number | null; busy: boolean; }
  const volumeSender = useRef<Sender>({ next: null, busy: false });
  const brightnessSender = useRef<Sender>({ next: null, busy: false });

  useEffect(() => {
    if (!vbOpen) return;

    const handleOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        !vbPopoverRef.current?.contains(target) &&
        !vbButtonRef.current?.contains(target)
      ) {
        setVbOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setVbOpen(false);
    };

    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [vbOpen]);

  const pushVolume = (value: number) => {
    const sender = volumeSender.current;
    sender.next = value;
    if (sender.busy) return;
    const pump = (): void => {
      if (sender.next === null) { sender.busy = false; return; }
      const target = sender.next; sender.next = null; sender.busy = true;
      setVolume(target).catch(() => {}).finally(pump);
    };
    pump();
  };

  const pushBrightness = (value: number) => {
    const sender = brightnessSender.current;
    sender.next = value;
    if (sender.busy) return;
    const pump = (): void => {
      if (sender.next === null) { sender.busy = false; return; }
      const target = sender.next; sender.next = null; sender.busy = true;
      setBrightness(target).catch(() => {}).finally(pump);
    };
    pump();
  };

  const changeVolume = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = clampLevel(Number(event.target.value));
    volumeTouched.current = Date.now();
    setVolumeState(value);
    pushVolume(value);
  };

  const changeBrightness = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = clampLevel(Number(event.target.value));
    brightnessTouched.current = Date.now();
    setBrightnessState(value);
    pushBrightness(value);
  };

  // Sync with stats when not dragging
  useEffect(() => {
    if (volumeDrag.current || Date.now() - volumeTouched.current < 600) return;
    setVolumeState(stats.volume);
  }, [stats.volume]);

  useEffect(() => {
    if (brightnessDrag.current || Date.now() - brightnessTouched.current < 600) return;
    setBrightnessState(stats.brightness);
  }, [stats.brightness]);

  return (
    <div className="card">
      <header className="card-head">
        <div className="brand">
          <span className="brand-mark">
            <CrestMark size={20} />
          </span>
          <span className="brand-name">CREST</span>
          <span className="live-dot" title="Running" />
        </div>
        <div className="head-clock-wrap">
          <div className="head-clock">
            <div className="head-time">
              {formatClock(now, settings.use24h, settings.showSeconds)}
            </div>
            <div className="head-date">{formatDate(now)}</div>
          </div>
          <div className="head-controls">
            <button
              ref={vbButtonRef}
              type="button"
              className={`head-tab ${vbOpen ? "active" : ""}`}
              onClick={() => setVbOpen(!vbOpen)}
              aria-label="Volume & Brightness"
              title="Volume & Brightness"
            >
              <Volume2 size={15} strokeWidth={2} />
              <Sun size={11} className="vb-sun" />
            </button>
            <button
              type="button"
              className="head-settings"
              onClick={() => {
                setVbOpen(false);
                onTab("settings");
              }}
              aria-label="Settings"
              title="Settings"
            >
              <Settings2 size={16} strokeWidth={2} />
            </button>
          </div>
        </div>
      </header>

      <nav className="tabs" role="tablist" aria-label="Crest panels">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            aria-label={id === "clipboard" ? "Clipboard" : undefined}
            className={`tab ${tab === id ? "active" : ""}`}
            onClick={() => {
              setVbOpen(false);
              onTab(id);
            }}
          >
            <Icon size={14} strokeWidth={2} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <section
        className={`panel ${scroll ? "scroll" : ""}`}
        role="tabpanel"
      >
        <div className="panel-inner" key={tab}>
          {tab === "now" && (
            <NowPanel
              playing={playing}
              position={position}
              lyrics={lyrics}
              showLyrics={settings.showLyrics}
              onControl={onControl}
              onSeek={onSeek}
            />
          )}
          {tab === "system" && <SystemPanel stats={stats} />}
          {tab === "note" && (
            <NotePanel value={note} saved={saved} onChange={onNote} />
          )}
          {tab === "clipboard" && (
            <ClipboardPanel
              clips={clips}
              loading={clipsLoading}
              onCopy={onCopyClip}
              onDelete={onDeleteClip}
              onClear={onClearClips}
              onRefresh={onRefreshClips}
              onDragging={onClipDragging}
            />
          )}
          {tab === "settings" && (
            <SettingsPanel
              settings={settings}
              onChange={onChangeSettings}
              onHide={onHide}
              onQuit={onQuit}
            />
          )}
        </div>
      </section>

      {vbOpen && (
        <div
          ref={vbPopoverRef}
          className="vb-popover"
          role="dialog"
          aria-label="Volume and brightness"
        >
          <VolumeBrightnessPanel
            volume={volume}
            brightness={brightness}
            onVolumeChange={changeVolume}
            onBrightnessChange={changeBrightness}
            onVolumeDrag={(dragging: boolean) => {
              volumeDrag.current = dragging;
            }}
            onBrightnessDrag={(dragging: boolean) => {
              brightnessDrag.current = dragging;
            }}
            volumeTouched={volumeTouched}
            brightnessTouched={brightnessTouched}
          />
        </div>
      )}

      <footer className="card-foot">
        <span>Esc to close · {reopen}</span>
        <span>
          {osLabel(stats.os)} · v0.1.0
        </span>
      </footer>
    </div>
  );
}
