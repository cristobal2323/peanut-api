import * as Haptics from "expo-haptics";

// Haptics are a nicety: never let a failure (simulator, unsupported device) surface.
const safe = (run: () => Promise<void>) => {
  run().catch(() => undefined);
};

export const haptics = {
  /** Moving between items: deck swipe, tab change, filter. */
  selection: () => safe(() => Haptics.selectionAsync()),
  /** Pressing a primary control. */
  tap: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  success: () =>
    safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () =>
    safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
};
