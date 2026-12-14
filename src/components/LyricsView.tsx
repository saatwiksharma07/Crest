import { memo, useEffect, useMemo, useRef } from "react";
import type { LyricsState } from "../lib/lyrics";

interface LyricsViewProps {
  lyrics: LyricsState;
  position: number;
}

function LyricsViewInner({ lyrics, position }: LyricsViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLParagraphElement>(null);

  const synced = lyrics.status === "ready" ? lyrics.synced : [];
  const active = useMemo(() => {
    if (synced.length === 0) return -1;
    let index = -1;
    for (let i = 0; i < synced.length; i += 1) {
      const time = synced[i].time;
      if (time !== null && time <= position + 0.2) index = i;
    }
    return index;
  }, [synced, position]);

  useEffect(() => {
    const container = scrollRef.current;
    const line = activeRef.current;
    if (!container || !line || active < 0) return;
    const top = line.offsetTop - container.clientHeight / 2 + line.clientHeight / 2;
    container.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }, [active]);

  if (lyrics.status === "idle" || lyrics.status === "loading") {
    return (
      <div className="lyrics lyrics-loading" aria-live="polite">
        <span />
        <span />
        <span />
      </div>
    );
  }

  if (lyrics.status === "none") {
    return (
      <div className="lyrics lyrics-empty">
        <strong>Lyrics not available</strong>
        {lyrics.instrumental && <span>Instrumental track</span>}
      </div>
    );
  }

  if (lyrics.status === "ready" && lyrics.instrumental && synced.length === 0) {
    return (
      <div className="lyrics lyrics-empty">
        <strong>Lyrics not available</strong>
        <span>Instrumental track</span>
      </div>
    );
  }

  if (synced.length > 0) {
    return (
      <div className="lyrics" ref={scrollRef} aria-label="Lyrics">
        {synced.map((line, index) => (
          <p
            key={`${line.time}-${index}`}
            ref={index === active ? activeRef : undefined}
            className={`lyric ${index === active ? "active" : ""} ${
              index < active ? "past" : ""
            }`}
          >
            {line.text}
          </p>
        ))}
      </div>
    );
  }

  if (lyrics.status === "ready" && lyrics.plain.length > 0) {
    return (
      <div className="lyrics lyrics-plain" aria-label="Lyrics">
        {lyrics.plain.map((line, index) => (
          <p key={`${line}-${index}`} className="lyric plain-line">
            {line}
          </p>
        ))}
      </div>
    );
  }

  return (
    <div className="lyrics lyrics-empty">
      <strong>Lyrics not available</strong>
    </div>
  );
}

export const LyricsView = memo(LyricsViewInner);
