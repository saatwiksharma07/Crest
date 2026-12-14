import { memo } from "react";
import { BatteryCharging, BatteryMedium } from "lucide-react";
import type { NowPlaying } from "../lib/types";
import { CrestMark } from "./CrestMark";

interface PillProps {
  clock: string;
  playing: NowPlaying;
  battery: number | null;
  charging: boolean;
  showBattery: boolean;
  onOpen: () => void;
}

function PillInner({
  clock,
  playing,
  battery,
  charging,
  showBattery,
  onOpen,
}: PillProps) {
  return (
    <button
      type="button"
      className="pill"
      onClick={onOpen}
      aria-label="Open Crest"
    >
      {playing.active && playing.artwork ? (
        <img
          className="pill-art"
          src={playing.artwork}
          alt=""
          draggable={false}
        />
      ) : (
        <CrestMark size={17} className="pill-mark" />
      )}
      <span className="pill-time">{clock}</span>
      <span className="pill-spacer" />

      {playing.active && (
        <span
          className={`eq ${playing.playing ? "playing" : ""}`}
          aria-label={playing.playing ? "Playing" : "Paused"}
          role="img"
        >
          <i />
          <i />
          <i />
        </span>
      )}

      {showBattery &&
        (battery !== null ? (
          <span className="battery">
            {charging ? (
              <BatteryCharging size={14} aria-hidden="true" />
            ) : (
              <BatteryMedium size={14} aria-hidden="true" />
            )}
            <span>{battery}%</span>
          </span>
        ) : (
          <span className="battery">{charging ? "AC" : "—"}</span>
        ))}
    </button>
  );
}

export const Pill = memo(PillInner);
