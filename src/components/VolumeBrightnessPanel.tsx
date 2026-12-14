import { memo, useEffect, useState } from "react";
import { Volume2, VolumeX, Sun, Monitor } from "lucide-react";

interface VolumeBrightnessPanelProps {
  volume: number | null;
  brightness: number | null;
  onVolumeChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onBrightnessChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onVolumeDrag: (dragging: boolean) => void;
  onBrightnessDrag: (dragging: boolean) => void;
  volumeTouched: React.MutableRefObject<number>;
  brightnessTouched: React.MutableRefObject<number>;
}

const clampLevel = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

function VolumeBrightnessPanelInner({
  volume,
  brightness,
  onVolumeChange,
  onBrightnessChange,
  onVolumeDrag,
  onBrightnessDrag,
  volumeTouched,
  brightnessTouched,
}: VolumeBrightnessPanelProps) {
  const [localVolume, setLocalVolume] = useState(volume);
  const [localBrightness, setLocalBrightness] = useState(brightness);

  // Sync with parent when not dragging
  useEffect(() => {
    if (!volumeTouched.current || Date.now() - volumeTouched.current > 600) {
      setLocalVolume(volume);
    }
    if (!brightnessTouched.current || Date.now() - brightnessTouched.current > 600) {
      setLocalBrightness(brightness);
    }
  }, [volume, brightness]);

  const handleVolumeChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = clampLevel(Number(event.target.value));
    setLocalVolume(value);
    onVolumeChange(event);
  };

  const handleBrightnessChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = clampLevel(Number(event.target.value));
    setLocalBrightness(value);
    onBrightnessChange(event);
  };

  const handleVolumeDragEnd = (event: React.PointerEvent<HTMLInputElement>) => {
    onVolumeDrag(false);
    const value = clampLevel(Number(event.currentTarget.value));
    volumeTouched.current = Date.now();
    setLocalVolume(value);
    onVolumeChange(event as unknown as React.ChangeEvent<HTMLInputElement>);
  };

  const handleBrightnessDragEnd = (event: React.PointerEvent<HTMLInputElement>) => {
    onBrightnessDrag(false);
    const value = clampLevel(Number(event.currentTarget.value));
    brightnessTouched.current = Date.now();
    setLocalBrightness(value);
    onBrightnessChange(event as unknown as React.ChangeEvent<HTMLInputElement>);
  };

  return (
    <div className="vb-panel">
      <div className="vb-control">
        <div className="vb-label">
          <Volume2 size={13} />
          <span>Volume</span>
        </div>
        <div className="vb-value">
          {localVolume === null ? (
            <VolumeX size={13} className="vb-na" />
          ) : (
            `${localVolume}%`
          )}
        </div>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          value={localVolume ?? 0}
          disabled={localVolume === null}
          onChange={handleVolumeChange}
          onPointerDown={() => onVolumeDrag(true)}
          onPointerUp={handleVolumeDragEnd}
          onPointerCancel={() => onVolumeDrag(false)}
          className="vb-range"
          aria-label="Volume"
        />
      </div>

      <div className="vb-divider" />

      <div className="vb-control">
        <div className="vb-label">
          <Sun size={13} />
          <span>Brightness</span>
        </div>
        <div className="vb-value">
          {localBrightness === null ? (
            <Monitor size={13} className="vb-na" />
          ) : (
            `${localBrightness}%`
          )}
        </div>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          value={localBrightness ?? 0}
          disabled={localBrightness === null}
          onChange={handleBrightnessChange}
          onPointerDown={() => onBrightnessDrag(true)}
          onPointerUp={handleBrightnessDragEnd}
          onPointerCancel={() => onBrightnessDrag(false)}
          className="vb-range"
          aria-label="Brightness"
        />
      </div>
    </div>
  );
}

export const VolumeBrightnessPanel = memo(VolumeBrightnessPanelInner);