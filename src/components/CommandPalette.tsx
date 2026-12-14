import {
  BatteryCharging,
  BatteryMedium,
  Cpu,
  HelpCircle,
  Loader2,
  LogOut,
  Music2,
  NotebookPen,
  PanelTopClose,
  Play,
  Pause,
  Power,
  Settings2,
  SkipBack,
  SkipForward,
  Wifi,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Clip } from "../lib/types";
import * as bridge from "../lib/bridge";
import type { NowPlaying, Settings, Tab } from "../lib/types";

interface Command {
  id: string;
  label: string;
  description: string;
  icon: React.ReactNode;
  keywords: string[];
  action: () => void | Promise<void>;
  shortcut?: string;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  playing: NowPlaying;
  clips: Clip[];
  onTab: (tab: Tab) => void;
  onControl: (action: "toggle" | "next" | "prev") => void;
  onSeek: (seconds: number) => void;
  onHide: () => void;
  onQuit: () => void;
  settings: Settings;
  onChangeSettings: (patch: Partial<Settings>) => void;
}

const shortcutLabels: Record<string, string> = {
  "MediaPlayPause": "⏯",
  "MediaNextTrack": "⏭",
  "MediaPreviousTrack": "⏮",
  "Escape": "Esc",
};

function formatShortcut(shortcut: string): string {
  return shortcutLabels[shortcut] || shortcut;
}

export function CommandPalette({
  isOpen,
  onClose,
  playing,
  clips: _clips,
  onTab,
  onControl,
  onSeek: _onSeek,
  onHide,
  onQuit,
  settings,
  onChangeSettings,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [commands, setCommands] = useState<Command[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<HTMLDivElement>(null);

  // Build commands list
  useEffect(() => {
    const allCommands: Command[] = [
      // Navigation
      {
        id: "nav.now",
        label: "Now Playing",
        description: "View current track and lyrics",
        icon: <Music2 size={16} />,
        keywords: ["now", "playing", "music", "track", "song"],
        action: () => onTab("now"),
        shortcut: "1",
      },
      {
        id: "nav.system",
        label: "System Stats",
        description: "CPU, memory, GPU, network, battery",
        icon: <Cpu size={16} />,
        keywords: ["system", "stats", "cpu", "memory", "gpu", "network", "battery"],
        action: () => onTab("system"),
        shortcut: "2",
      },
      {
        id: "nav.note",
        label: "Quick Note",
        description: "Open the scratchpad",
        icon: <NotebookPen size={16} />,
        keywords: ["note", "scratchpad", "memo", "text"],
        action: () => onTab("note"),
        shortcut: "3",
      },
      {
        id: "nav.clips",
        label: "Clipboard Clips",
        description: "View pinned screenshots",
        icon: <Wifi size={16} />,
        keywords: ["clipboard", "clips", "screenshots", "images", "copy"],
        action: () => onTab("clipboard"),
        shortcut: "4",
      },
      {
        id: "nav.settings",
        label: "Settings",
        description: "Configure Crest",
        icon: <Settings2 size={16} />,
        keywords: ["settings", "preferences", "config", "theme", "glass"],
        action: () => onTab("settings"),
        shortcut: "6",
      },

      // Media Controls
      {
        id: "media.playpause",
        label: playing.playing ? "Pause" : "Play",
        description: playing.playing ? "Pause current track" : "Resume playback",
        icon: playing.playing ? <Pause size={16} /> : <Play size={16} />,
        keywords: ["play", "pause", "music", "control"],
        action: () => onControl("toggle"),
        shortcut: "⏯",
      },
      {
        id: "media.next",
        label: "Next Track",
        description: "Skip to next track",
        icon: <SkipForward size={16} />,
        keywords: ["next", "skip", "forward", "track"],
        action: () => onControl("next"),
        shortcut: "⏭",
      },
      {
        id: "media.prev",
        label: "Previous Track",
        description: "Go back to previous track",
        icon: <SkipBack size={16} />,
        keywords: ["previous", "prev", "back", "track"],
        action: () => onControl("prev"),
        shortcut: "⏮",
      },

      // Quick Settings
      {
        id: "settings.lyrics",
        label: settings.showLyrics ? "Hide Lyrics" : "Show Lyrics",
        description: settings.showLyrics ? "Disable lyrics lookup" : "Enable lyrics lookup",
        icon: <HelpCircle size={16} />,
        keywords: ["lyrics", "text", "words"],
        action: () => onChangeSettings({ showLyrics: !settings.showLyrics }),
      },
      {
        id: "settings.battery",
        label: settings.showBattery ? "Hide Battery" : "Show Battery",
        description: settings.showBattery ? "Hide battery in pill" : "Show battery in pill",
        icon: settings.showBattery ? <BatteryMedium size={16} /> : <BatteryCharging size={16} />,
        keywords: ["battery", "power", "pill"],
        action: () => onChangeSettings({ showBattery: !settings.showBattery }),
      },
      {
        id: "settings.seconds",
        label: settings.showSeconds ? "Hide Seconds" : "Show Seconds",
        description: settings.showSeconds ? "Hide seconds in clock" : "Show seconds in clock",
        icon: <Loader2 size={16} />,
        keywords: ["seconds", "clock", "time"],
        action: () => onChangeSettings({ showSeconds: !settings.showSeconds }),
      },

      // Theme quick switch
      {
        id: "theme.ember",
        label: "Theme: Ember",
        description: "Warm amber accent",
        icon: <span style={{ width: 16, height: 16, background: "#ffb45f", borderRadius: 4, display: "block" }} />,
        keywords: ["theme", "ember", "amber", "orange", "warm"],
        action: () => onChangeSettings({ theme: "ember" }),
      },
      {
        id: "theme.grove",
        label: "Theme: Grove",
        description: "Fresh green accent",
        icon: <span style={{ width: 16, height: 16, background: "#8fe3b0", borderRadius: 4, display: "block" }} />,
        keywords: ["theme", "grove", "green", "nature"],
        action: () => onChangeSettings({ theme: "grove" }),
      },
      {
        id: "theme.tide",
        label: "Theme: Tide",
        description: "Cool blue accent",
        icon: <span style={{ width: 16, height: 16, background: "#7dd3fc", borderRadius: 4, display: "block" }} />,
        keywords: ["theme", "tide", "blue", "ocean", "cool"],
        action: () => onChangeSettings({ theme: "tide" }),
      },
      {
        id: "theme.slate",
        label: "Theme: Slate",
        description: "Neutral gray accent",
        icon: <span style={{ width: 16, height: 16, background: "#d7dde6", borderRadius: 4, display: "block" }} />,
        keywords: ["theme", "slate", "gray", "grey", "neutral"],
        action: () => onChangeSettings({ theme: "slate" }),
      },

      // Glass quick switch
      {
        id: "glass.classic",
        label: "Glass: Classic",
        description: "Deep tinted glass",
        icon: <span style={{ width: 16, height: 16, background: "linear-gradient(135deg, rgba(255,255,255,0.18), rgba(8,10,14,0.92))", borderRadius: 4, display: "block" }} />,
        keywords: ["glass", "classic", "dark", "tinted"],
        action: () => onChangeSettings({ glass: "classic" }),
      },
      {
        id: "glass.liquid",
        label: "Glass: Liquid",
        description: "Clear glass with liquid highlights",
        icon: <span style={{ width: 16, height: 16, background: "linear-gradient(135deg, rgba(170,214,255,0.82), rgba(64,118,182,0.5))", borderRadius: 4, display: "block" }} />,
        keywords: ["glass", "liquid", "clear", "water"],
        action: () => onChangeSettings({ glass: "liquid" }),
      },
      {
        id: "glass.candy",
        label: "Glass: Candy",
        description: "Glossy accent tint with soft glow",
        icon: <span style={{ width: 16, height: 16, background: "linear-gradient(135deg, #ff9ecb, #1d1226)", borderRadius: 4, display: "block" }} />,
        keywords: ["glass", "candy", "pink", "glossy", "glow"],
        action: () => onChangeSettings({ glass: "candy" }),
      },
      {
        id: "glass.acrylic",
        label: "Glass: Acrylic",
        description: "Soft frost with fine grain",
        icon: <span style={{ width: 16, height: 16, background: "linear-gradient(135deg, rgba(236,240,246,0.7), rgba(122,132,148,0.4))", borderRadius: 4, display: "block" }} />,
        keywords: ["glass", "acrylic", "frost", "grain", "blur"],
        action: () => onChangeSettings({ glass: "acrylic" }),
      },

      // Power
      {
        id: "power.sleep",
        label: "Sleep",
        description: "Put computer to sleep",
        icon: <Power size={16} />,
        keywords: ["sleep", "suspend", "standby", "power"],
        action: () => {
          bridge.powerSleep().catch(console.error);
          onClose();
        },
      },
      {
        id: "power.restart",
        label: "Restart",
        description: "Restart the computer",
        icon: <Power size={16} />,
        keywords: ["restart", "reboot", "power"],
        action: () => {
          bridge.powerRestart().catch(console.error);
          onClose();
        },
      },
      {
        id: "power.shutdown",
        label: "Shut Down",
        description: "Turn off the computer",
        icon: <Power size={16} />,
        keywords: ["shutdown", "shut down", "power off", "turn off"],
        action: () => {
          bridge.powerShutdown().catch(console.error);
          onClose();
        },
      },

      // Window
      {
        id: "window.hide",
        label: "Hide Island",
        description: "Hide the Crest island",
        icon: <PanelTopClose size={16} />,
        keywords: ["hide", "close", "minimize", "window"],
        action: () => onHide(),
        shortcut: "Esc",
      },
      {
        id: "window.quit",
        label: "Quit Crest",
        description: "Exit the application",
        icon: <LogOut size={16} />,
        keywords: ["quit", "exit", "close app"],
        action: () => onQuit(),
      },
    ];

    setCommands(allCommands);
  }, [
    playing.playing,
    settings.showLyrics,
    settings.showBattery,
    settings.showSeconds,
    settings.theme,
    settings.glass,
    onTab,
    onControl,
    onChangeSettings,
    onHide,
    onQuit,
  ]);

  // Filter commands based on query
  const filteredCommands = commands.filter((cmd) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      cmd.label.toLowerCase().includes(q) ||
      cmd.description.toLowerCase().includes(q) ||
      cmd.keywords.some((k) => k.toLowerCase().includes(q))
    );
  });

  // Reset selection when query changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  // Handle keyboard navigation
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isOpen) return;

      switch (event.key) {
        case "ArrowDown":
          event.preventDefault();
          setSelectedIndex((prev) =>
            Math.min(prev + 1, filteredCommands.length - 1)
          );
          break;
        case "ArrowUp":
          event.preventDefault();
          setSelectedIndex((prev) => Math.max(prev - 1, 0));
          break;
        case "Enter":
          event.preventDefault();
          if (filteredCommands[selectedIndex]) {
            filteredCommands[selectedIndex].action();
            if (filteredCommands[selectedIndex].id !== "media.playpause" &&
                filteredCommands[selectedIndex].id !== "media.next" &&
                filteredCommands[selectedIndex].id !== "media.prev") {
              onClose();
            }
          }
          break;
        case "Escape":
          onClose();
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, filteredCommands, selectedIndex, onClose]);

  // Focus input on open
  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [isOpen]);

  // Scroll selected item into view
  useEffect(() => {
    if (itemsRef.current) {
      const selected = itemsRef.current.querySelector(
        `[data-index="${selectedIndex}"]`
      );
      selected?.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex, filteredCommands]);

  if (!isOpen) return null;

  return (
    <div className="command-palette-overlay" onClick={onClose}>
      <div className="command-palette" onClick={(e) => e.stopPropagation()}>
        <div className="command-palette-header">
          <div className="command-palette-search">
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Type a command..."
              aria-label="Command search"
              autoComplete="off"
              spellCheck={false}
            />
            <kbd className="command-palette-hint">⌘K</kbd>
          </div>
        </div>

        <div className="command-palette-results" ref={itemsRef}>
          {filteredCommands.length === 0 ? (
            <div className="command-palette-empty">
              <HelpCircle size={20} />
              <span>No commands found</span>
            </div>
          ) : (
            filteredCommands.map((cmd, index) => (
              <button
                key={cmd.id}
                type="button"
                className={`command-palette-item ${index === selectedIndex ? "selected" : ""}`}
                data-index={index}
                onClick={() => {
                  cmd.action();
                  if (cmd.id !== "media.playpause" &&
                      cmd.id !== "media.next" &&
                      cmd.id !== "media.prev") {
                    onClose();
                  }
                }}
                onMouseEnter={() => setSelectedIndex(index)}
              >
                <span className="command-palette-item-icon">{cmd.icon}</span>
                <div className="command-palette-item-content">
                  <span className="command-palette-item-label">{cmd.label}</span>
                  <span className="command-palette-item-desc">{cmd.description}</span>
                </div>
                {cmd.shortcut && (
                  <kbd className="command-palette-item-shortcut">
                    {formatShortcut(cmd.shortcut)}
                  </kbd>
                )}
              </button>
            ))
          )}
        </div>

        <div className="command-palette-footer">
          <kbd>↑↓</kbd> Navigate · <kbd>Enter</kbd> Select · <kbd>Esc</kbd> Close
        </div>
      </div>
    </div>
  );
}