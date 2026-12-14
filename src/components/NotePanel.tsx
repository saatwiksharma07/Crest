import { memo } from "react";

interface NotePanelProps {
  value: string;
  saved: boolean;
  onChange: (value: string) => void;
}

function NotePanelInner({ value, saved, onChange }: NotePanelProps) {
  return (
    <div className="note-wrap">
      <textarea
        className="note"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="A scratchpad that stays on this machine…"
        spellCheck={false}
        aria-label="Quick note"
      />
      <div className="note-meta">
        <span>{value.length} chars</span>
        <span>{saved ? "Saved locally" : "Saving…"}</span>
      </div>
    </div>
  );
}

export const NotePanel = memo(NotePanelInner);
