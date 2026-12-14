import { memo, useRef, useState } from "react";
import { Music2, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { formatClockTime } from "../lib/format";
import type { LyricsState } from "../lib/lyrics";
import type { NowPlaying } from "../lib/types";
import { LyricsView } from "./LyricsView";

interface NowPanelProps {
  playing: NowPlaying;
  position: number;
  lyrics: LyricsState;
  showLyrics: boolean;
  onControl: (action: "toggle" | "next" | "prev") => void;
  onSeek: (seconds: number) => void;
}

function NowPanelInner({
  playing,
  position,
  lyrics,
  showLyrics,
  onControl,
  onSeek,
}: NowPanelProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const scrubbing = useRef(false);
  const [scrub, setScrub] = useState<number | null>(null);

  if (!playing.active) {
    return (
      <div className="empty">
        <Music2 size={22} strokeWidth={1.6} />
        <strong>Nothing playing</strong>
        <span>Start something in Spotify, Music or your browser.</span>
      </div>
    );
  }

  const duration = playing.duration;
  const shown = scrub ?? position;
  const ratio = duration > 0 ? Math.min(1, Math.max(0, shown / duration)) : 0;

  const ratioAt = (clientX: number) => {
    const bar = barRef.current;
    if (!bar) return 0;
    const rect = bar.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  };

  const preview = (clientX: number) => {
    if (duration <= 0) return;
    setScrub(ratioAt(clientX) * duration);
  };

  const commit = (clientX: number) => {
    if (!scrubbing.current) return;
    scrubbing.current = false;
    const next = ratioAt(clientX) * duration;
    setScrub(null);
    onSeek(next);
  };

  const canSeek = playing.canSeek && duration > 0;

  return (
    <div className="now">
      <div className="now-top">
        <div className="art">
          {playing.artwork ? (
            <img src={playing.artwork} alt="" draggable={false} />
          ) : (
            <Music2 size={24} strokeWidth={1.5} />
          )}
        </div>
        <div className="now-meta">
          <div className="eyebrow">
            <span className="eyebrow-dot" />
            {playing.app || "Now playing"}
          </div>
          <div className="now-title" title={playing.title}>
            {playing.title}
          </div>
          <div className="now-artist" title={playing.artist}>
            {playing.artist || playing.album}
          </div>
          {playing.album && playing.artist && (
            <div className="now-album" title={playing.album}>
              {playing.album}
            </div>
          )}
        </div>
      </div>

      {showLyrics && <LyricsView lyrics={lyrics} position={shown} />}

      {duration > 0 && (
        <>
          <div
            ref={barRef}
            className={`scrub ${canSeek ? "" : "disabled"} ${
              scrub !== null ? "scrubbing" : ""
            }`}
            role="slider"
            tabIndex={canSeek ? 0 : -1}
            aria-label="Seek"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(shown)}
            aria-valuetext={`${formatClockTime(shown)} of ${formatClockTime(duration)}`}
            onPointerDown={(event) => {
              if (!canSeek) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              scrubbing.current = true;
              preview(event.clientX);
            }}
            onPointerMove={(event) => {
              if (!scrubbing.current) return;
              preview(event.clientX);
            }}
            onPointerUp={(event) => commit(event.clientX)}
            onPointerCancel={() => {
              scrubbing.current = false;
              setScrub(null);
            }}
            onKeyDown={(event) => {
              if (!canSeek) return;
              const step = event.shiftKey ? 30 : 5;
              if (event.key === "ArrowRight") {
                event.preventDefault();
                onSeek(Math.min(duration, position + step));
              } else if (event.key === "ArrowLeft") {
                event.preventDefault();
                onSeek(Math.max(0, position - step));
              } else if (event.key === "Home") {
                event.preventDefault();
                onSeek(0);
              } else if (event.key === "End") {
                event.preventDefault();
                onSeek(duration);
              }
            }}
          >
            <div className="progress">
              <i style={{ width: `${ratio * 100}%` }} />
              {canSeek && <b style={{ left: `${ratio * 100}%` }} />}
            </div>
          </div>
          <div className="times">
            <span>{formatClockTime(shown)}</span>
            <span>-{formatClockTime(Math.max(0, duration - shown))}</span>
          </div>
        </>
      )}

      <div className="controls">
        <button
          type="button"
          className="ctl"
          aria-label="Previous track"
          onPointerDown={(event) => {
            event.preventDefault();
            onControl("prev");
          }}
          onClick={(event) => {
            if (event.detail === 0) onControl("prev");
          }}
        >
          <SkipBack size={17} fill="currentColor" />
        </button>
        <button
          type="button"
          className="ctl primary"
          aria-label={playing.playing ? "Pause" : "Play"}
          onPointerDown={(event) => {
            event.preventDefault();
            onControl("toggle");
          }}
          onClick={(event) => {
            if (event.detail === 0) onControl("toggle");
          }}
        >
          {playing.playing ? (
            <Pause size={19} fill="currentColor" />
          ) : (
            <Play size={19} fill="currentColor" />
          )}
        </button>
        <button
          type="button"
          className="ctl"
          aria-label="Next track"
          onPointerDown={(event) => {
            event.preventDefault();
            onControl("next");
          }}
          onClick={(event) => {
            if (event.detail === 0) onControl("next");
          }}
        >
          <SkipForward size={17} fill="currentColor" />
        </button>
      </div>
    </div>
  );
}

export const NowPanel = memo(NowPanelInner);