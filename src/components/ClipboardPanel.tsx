import { memo, useEffect, useRef, useState, type DragEvent } from "react";
import { Check, Copy, Images, Trash2, X } from "lucide-react";
import { assetUrl, setDragging } from "../lib/bridge";
import { formatAgo } from "../lib/format";
import type { Clip } from "../lib/types";

interface ClipboardPanelProps {
  clips: Clip[];
  loading: boolean;
  onCopy: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClear: () => Promise<void>;
  onRefresh: () => void;
  onDragging: (active: boolean) => void;
}

function ClipboardPanelInner({
  clips,
  loading,
  onCopy,
  onDelete,
  onClear,
  onRefresh,
  onDragging,
}: ClipboardPanelProps) {
  const [copied, setCopied] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const copyTimer = useRef<number | null>(null);
  const confirmTimer = useRef<number | null>(null);
  const blobs = useRef(new Map<string, Blob>());

  // Pull each thumbnail in as a Blob so a drag can hand other apps a real
  // image file instead of a local URL they cannot read.
  useEffect(() => {
    let alive = true;
    for (const clip of clips) {
      if (blobs.current.has(clip.id)) continue;
      fetch(assetUrl(clip.path))
        .then((response) => (response.ok ? response.blob() : null))
        .then((blob) => {
          if (alive && blob && blob.size > 0) blobs.current.set(clip.id, blob);
        })
        .catch(() => {});
    }
    return () => {
      alive = false;
    };
  }, [clips]);

  const draggingRef = useRef(false);

  const endDrag = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    onDragging(false);
    void setDragging(false);
  };

  useEffect(() => {
    onRefresh();
    return () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      if (confirmTimer.current !== null) window.clearTimeout(confirmTimer.current);
      if (draggingRef.current) {
        draggingRef.current = false;
        onDragging(false);
        void setDragging(false);
      }
    };
  }, [onRefresh, onDragging]);

  const startDrag = (
    event: DragEvent<HTMLImageElement>,
    clip: Clip,
    src: string,
  ) => {
    draggingRef.current = true;
    onDragging(true);
    void setDragging(true);

    event.dataTransfer.effectAllowed = "copy";
    const blob = blobs.current.get(clip.id);
    if (blob && blob.size > 0) {
      try {
        event.dataTransfer.items.add(
          new File([blob], `crest-${clip.id}.png`, { type: "image/png" }),
        );
      } catch {
        // Older webviews only accept URL payloads; fall through to those.
      }
    }
    event.dataTransfer.setData("text/uri-list", src);
    event.dataTransfer.setData("text/plain", src);
    event.dataTransfer.setData(
      "DownloadURL",
      `image/png:crest-${clip.id}.png:${src}`,
    );
  };

  const copy = async (id: string) => {
    try {
      await onCopy(id);
      setCopied(id);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(null), 1800);
    } catch {
      setCopied(null);
    }
  };

  const handleClear = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      if (confirmTimer.current !== null) window.clearTimeout(confirmTimer.current);
      confirmTimer.current = window.setTimeout(() => setConfirmClear(false), 3000);
      return;
    }
    setConfirmClear(false);
    await onClear();
  };

  return (
    <div className="clips">
      <div className="clips-head">
        <div className="clips-title">
          <Images size={13} />
          <span>Pinboard</span>
          <span className="clips-count">{clips.length}/15</span>
        </div>
        <button
          type="button"
          className={`clips-clear ${confirmClear ? "armed" : ""}`}
          onClick={handleClear}
          disabled={clips.length === 0}
        >
          <Trash2 size={12} />
          {confirmClear ? "Sure?" : "Clear"}
        </button>
      </div>

      {loading && clips.length === 0 ? (
        <div className="clips-grid">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <div className="clip-card skeleton" key={index} />
          ))}
        </div>
      ) : clips.length === 0 ? (
        <div className="clips-empty">
          <ClipboardCopyIcon />
          <strong>No screenshots yet</strong>
          <span>
            Take one with Win+Shift+S, PrtScn or ⌘⇧4. It gets pinned here
            automatically.
          </span>
        </div>
      ) : (
        <div className="clips-grid">
          {clips.map((clip) => {
            const src = assetUrl(clip.path);
            return (
              <div
                key={clip.id}
                className="clip-card"
                role="button"
                tabIndex={0}
                title="Click to copy · drag to drop"
                onClick={() => copy(clip.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    copy(clip.id);
                  }
                }}
              >
                <img
                  src={src}
                  alt={`Screenshot from ${formatAgo(clip.created)}`}
                  draggable
                  loading="lazy"
                  onDragStart={(event) => startDrag(event, clip, src)}
                  onDragEnd={endDrag}
                />
                <div className="clip-foot">
                  <span>{formatAgo(clip.created)}</span>
                  <span className={`clip-copy ${copied === clip.id ? "done" : ""}`}>
                    {copied === clip.id ? <Check size={11} /> : <Copy size={11} />}
                  </span>
                </div>
                <button
                  type="button"
                  className="clip-remove"
                  aria-label="Remove screenshot"
                  title="Remove"
                  onClick={(event) => {
                    event.stopPropagation();
                    void onDelete(clip.id);
                  }}
                >
                  <X size={12} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="clips-note">
        <span>Click copies · drag straight into an app</span>
        <span>Newest 15 · kept on this Mac/PC</span>
      </div>

      {copied && (
        <div className="clip-toast">
          <Check size={12} /> Copied — press Ctrl/⌘ V
        </div>
      )}
    </div>
  );
}

export const ClipboardPanel = memo(ClipboardPanelInner);

function ClipboardCopyIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="7" y="3" width="10" height="4" rx="1.4" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M7 5H5.8A1.8 1.8 0 0 0 4 6.8v13.4A1.8 1.8 0 0 0 5.8 22h12.4a1.8 1.8 0 0 0 1.8-1.8V6.8A1.8 1.8 0 0 0 18.2 5H17"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path d="m9.5 13 1.8 1.8 3.4-3.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
