import { create } from "zustand";
import { persist } from "zustand/middleware";

interface TimerSettings {
  customTimes: {
    focus: number;
    shortBreak: number;
    longBreak: number;
  };
  sessionsUntilLongBreak: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
}

interface TimerState {
  mode: "focus" | "shortBreak" | "longBreak";
  timeLeft: number;
  running: boolean;
  completed: number;
  customTimes: {
    focus: number;
    shortBreak: number;
    longBreak: number;
  };
  sessionsUntilLongBreak: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
}

interface StoreState {
  timerSettings: TimerSettings | null;
  timerState: TimerState | null;
  setTimerSettings: (settings: TimerSettings) => void;
  setTimerState: (state: TimerState) => void;
}

const DEFAULT_SETTINGS: TimerSettings = {
  customTimes: {
    focus: 25 * 60,
    shortBreak: 5 * 60,
    longBreak: 15 * 60,
  },
  sessionsUntilLongBreak: 4,
  autoStartBreaks: false,
  autoStartFocus: false,
};

export const useStore = create<StoreState>()(
  persist(
    (set) => ({
      timerSettings: DEFAULT_SETTINGS,
      timerState: null,
      setTimerSettings: (settings) => set({ timerSettings: settings }),
      setTimerState: (state) => set({ timerState: state }),
    }),
    {
      name: "crest-timer-storage",
      version: 1,
    }
  )
);