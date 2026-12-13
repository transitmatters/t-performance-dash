import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { BREAKPOINTS } from '../constants/breakpoints';

/**
 * The reader's saved Chart overlays, remembered per browser. Charts read them through
 * useChartOverlay, which lets a link's `?overlays=` override them.
 */
interface DisplayStore {
  /** Major event markers on date-range charts. */
  showEvents: boolean;
  /** The weather row under charts, and the shading pinned from it. */
  showWeather: boolean;
  /** The temperature row under charts, and the temperature line pinned from it. */
  showTemperature: boolean;
  /** Other lines' shuttles and suspensions, shaded in their line color. Off by default. */
  showOtherShutdowns: boolean;
  /** The time slow zones added to a trip, under its travel time and speed charts. Off by default. */
  showSlowZones: boolean;
  setShowEvents: (showEvents: boolean) => void;
  setShowWeather: (showWeather: boolean) => void;
  setShowTemperature: (showTemperature: boolean) => void;
  setShowOtherShutdowns: (showOtherShutdowns: boolean) => void;
  setShowSlowZones: (showSlowZones: boolean) => void;
}

/**
 * The weather and temperature rows start off on a phone, where they crowd the chart above them;
 * a reader can still turn them on from Chart overlays. Only decides a first visit's defaults.
 */
const startsWide = () =>
  typeof window === 'undefined' || window.matchMedia(`(min-width: ${BREAKPOINTS.md})`).matches;

export const useDisplayStore = create<DisplayStore>()(
  persist(
    (set) => ({
      showEvents: true,
      showWeather: startsWide(),
      showTemperature: startsWide(),
      showOtherShutdowns: false,
      showSlowZones: false,
      setShowEvents: (showEvents) => set({ showEvents }),
      setShowWeather: (showWeather) => set({ showWeather }),
      setShowTemperature: (showTemperature) => set({ showTemperature }),
      setShowOtherShutdowns: (showOtherShutdowns) => set({ showOtherShutdowns }),
      setShowSlowZones: (showSlowZones) => set({ showSlowZones }),
    }),
    // A browser that blocks storage just starts with the defaults each visit.
    { name: 'display-options', storage: createJSONStorage(() => localStorage) }
  )
);
