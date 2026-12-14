import { memo } from "react";
import { LogOut, PanelTopClose, Power } from "lucide-react";
import { glasses, themes } from "../lib/format";
import type {
  Align,
  Glass,
  IslandSize,
  Settings,
  Trigger,
} from "../lib/types";
import { powerRestart, powerShutdown, powerSleep } from "../lib/bridge";

interface SettingsPanelProps {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onHide: () => void;
  onQuit: () => void;
}

interface SwitchRowProps {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function SwitchRow({ label, hint, checked, onChange }: SwitchRowProps) {
  return (
    <div className="row">
      <div>
        <div className="row-label">{label}</div>
        {hint && <div className="row-hint">{hint}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className="switch"
        onClick={() => onChange(!checked)}
      >
        <i />
      </button>
    </div>
  );
}

const aligns: Array<{ id: Align; label: string }> = [
  { id: "left", label: "Left" },
  { id: "center", label: "Center" },
  { id: "right", label: "Right" },
];

const triggers: Array<{ id: Trigger; label: string; hint: string }> = [
  {
    id: "hover",
    label: "Hover",
    hint: "Opens as soon as the cursor rests on the pill",
  },
  {
    id: "click",
    label: "Click",
    hint: "Waits for a click on the pill",
  },
  {
    id: "hold",
    label: "Rest",
    hint: "Opens after resting on the pill for 1.5 seconds",
  },
];

const sizes: Array<{ id: IslandSize; label: string; hint: string }> = [
  { id: "small", label: "Small", hint: "Compact, out of the way" },
  { id: "medium", label: "Med", hint: "A little more room" },
  { id: "large", label: "Large", hint: "Roomier card and lyrics" },
];

const glassOptions = Object.entries(glasses).map(([id, option]) => ({
  id: id as Glass,
  ...option,
}));

function SettingsPanelInner({
  settings,
  onChange,
  onHide,
  onQuit,
}: SettingsPanelProps) {
  const trigger = triggers.find((item) => item.id === settings.trigger) ?? triggers[0];
  const size = sizes.find((item) => item.id === settings.size) ?? sizes[0];
  const glass = glasses[settings.glass] ?? glasses.classic;

  return (
    <div className="settings">
      <div className="section-label">Behaviour</div>
      <div className="row">
        <div>
          <div className="row-label">Open card</div>
          <div className="row-hint">{trigger.hint}</div>
        </div>
        <div className="segmented" role="group" aria-label="How the island opens">
          {triggers.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className={settings.trigger === id ? "active" : ""}
              aria-pressed={settings.trigger === id}
              onClick={() => onChange({ trigger: id })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="row">
        <div>
          <div className="row-label">Size</div>
          <div className="row-hint">{size.hint}</div>
        </div>
        <div className="segmented" role="group" aria-label="Island size">
          {sizes.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className={settings.size === id ? "active" : ""}
              aria-pressed={settings.size === id}
              onClick={() => onChange({ size: id })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <SwitchRow
        label="Show lyrics"
        hint="Looked up online for the current track"
        checked={settings.showLyrics}
        onChange={(showLyrics) => onChange({ showLyrics })}
      />
      <SwitchRow
        label="24-hour clock"
        checked={settings.use24h}
        onChange={(use24h) => onChange({ use24h })}
      />
      <SwitchRow
        label="Show seconds"
        checked={settings.showSeconds}
        onChange={(showSeconds) => onChange({ showSeconds })}
      />
      <SwitchRow
        label="Battery in pill"
        checked={settings.showBattery}
        onChange={(showBattery) => onChange({ showBattery })}
      />
      <SwitchRow
        label="Launch at login"
        checked={settings.launchAtLogin}
        onChange={(launchAtLogin) => onChange({ launchAtLogin })}
      />

      <div className="section-label">Theme</div>
      <div className="theme-grid">
        {Object.entries(themes).map(([id, theme]) => (
          <button
            key={id}
            type="button"
            className={`theme ${settings.theme === id ? "active" : ""}`}
            aria-pressed={settings.theme === id}
            onClick={() => onChange({ theme: id })}
          >
            <i style={{ background: theme.accent }} />
            <span>{theme.label}</span>
          </button>
        ))}
      </div>

      <div className="section-label">Glass</div>
      <div className="glass-grid">
        {glassOptions.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className={`glass ${settings.glass === id ? "active" : ""}`}
            aria-pressed={settings.glass === id}
            onClick={() => onChange({ glass: id })}
          >
            <i className={`glass-chip ${id}`} />
            <span>{label}</span>
          </button>
        ))}
      </div>
      <div className="glass-hint">{glass.hint}</div>

      <label className="slider-row">
        <span className="row-label">Blur</span>
        <input
          type="range"
          min={0}
          max={40}
          step={1}
          value={settings.blur}
          onChange={(event) => onChange({ blur: Number(event.target.value) })}
        />
        <span className="slider-value">{settings.blur}px</span>
      </label>

      <div className="section-label">Position</div>
      <div className="row align-row">
        <div className="row-label">Horizontal</div>
        <div className="segmented" role="group" aria-label="Island position">
          {aligns.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className={settings.align === id ? "active" : ""}
              aria-pressed={settings.align === id}
              onClick={() => onChange({ align: id })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <label className="slider-row">
        <span className="row-label">Top offset</span>
        <input
          type="range"
          min={0}
          max={160}
          step={2}
          value={settings.offsetY}
          onChange={(event) => onChange({ offsetY: Number(event.target.value) })}
        />
        <span className="slider-value">{settings.offsetY}px</span>
      </label>

      <label className="slider-row">
        <span className="row-label">Side nudge</span>
        <input
          type="range"
          min={-300}
          max={300}
          step={10}
          value={settings.offsetX}
          onChange={(event) => onChange({ offsetX: Number(event.target.value) })}
        />
        <span className="slider-value">{settings.offsetX}px</span>
      </label>

      <div className="section-label">Power</div>
      <div className="row align-row">
        <div className="row-label">System</div>
        <div className="segmented" role="group" aria-label="Power actions">
          <button
            type="button"
            className="ghost"
            onClick={() => powerSleep()}
            style={{ flex: 1 }}
          >
            <Power size={12} style={{ marginRight: 4 }} />
            Sleep
          </button>
          <button
            type="button"
            className="ghost"
            onClick={() => powerRestart()}
            style={{ flex: 1 }}
          >
            <Power size={12} style={{ marginRight: 4 }} />
            Restart
          </button>
          <button
            type="button"
            className="ghost danger"
            onClick={() => powerShutdown()}
            style={{ flex: 1 }}
          >
            <Power size={12} style={{ marginRight: 4 }} />
            Shut Down
          </button>
        </div>
      </div>

      <div className="actions">
        <button type="button" className="ghost" onClick={onHide}>
          <PanelTopClose size={13} /> Hide island
        </button>
        <button type="button" className="ghost danger" onClick={onQuit}>
          <LogOut size={13} /> Quit
        </button>
      </div>

      <div className="version">
        <span style={{ color: "var(--accent)" }}>Crest</span> 0.1.0 · Tauri 2
      </div>
    </div>
  );
}

export const SettingsPanel = memo(SettingsPanelInner);
