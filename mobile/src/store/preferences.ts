import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type Locale = "en" | "es";
export type ThemePreference = "light" | "dark" | "system";

export type NotificationPrefs = {
  nearby: boolean;
  matches: boolean;
  sightings: boolean;
  emailDigest: boolean;
};

type PreferencesState = {
  locale: Locale;
  onboardingDone: boolean;
  themeMode: ThemePreference;
  notifications: NotificationPrefs;
  setThemeMode: (mode: ThemePreference) => void;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  setOnboardingDone: (done: boolean) => void;
  setNotificationPref: (key: keyof NotificationPrefs, value: boolean) => void;
};

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set, get) => ({
      locale: "es",
      onboardingDone: false,
      themeMode: "light",
      notifications: {
        nearby: true,
        matches: true,
        sightings: true,
        emailDigest: false,
      },
      setThemeMode: (themeMode) => set({ themeMode }),
      setLocale: (locale) => set({ locale }),
      toggleLocale: () => {
        const current = get().locale;
        set({ locale: current === "es" ? "en" : "es" });
      },
      setOnboardingDone: (onboardingDone) => set({ onboardingDone }),
      setNotificationPref: (key, value) =>
        set((state) => ({
          notifications: { ...state.notifications, [key]: value },
        })),
    }),
    {
      name: "peanut-preferences",
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
