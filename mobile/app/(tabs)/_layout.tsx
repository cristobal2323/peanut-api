import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Tabs } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { fonts, springs, useAppTheme, type Palette } from "../../src/theme";
import { haptics } from "../../src/lib/haptics";
import { notificationsApi } from "../../src/api/notifications";
import { queryKeys } from "../../src/lib/queryClient";

function useUnreadCount() {
  const { data: notifications = [] } = useQuery({
    queryKey: queryKeys.notifications,
    queryFn: notificationsApi.list,
  });
  return notifications.filter((n) => !n.read).length;
}

type BottomTabBarProps = Parameters<
  NonNullable<React.ComponentProps<typeof Tabs>["tabBar"]>
>[0];

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

const ICONS: Record<string, { on: IconName; off: IconName }> = {
  index: { on: "home-variant", off: "home-variant-outline" },
  feed: { on: "account-group", off: "account-group-outline" },
  scan: { on: "line-scan", off: "line-scan" },
  notifications: { on: "bell", off: "bell-outline" },
  profile: { on: "account", off: "account-outline" },
};

// The active tab is wider and shows its label; the others are icon-only.
const ACTIVE_GROW = 2.3;
const PAD = 8;
const BAR_HEIGHT = 64;

const TabItem = ({
  focused,
  width,
  label,
  routeName,
  badge,
  c,
  onPress,
  onLongPress,
}: {
  focused: boolean;
  width: number;
  label: string;
  routeName: string;
  badge: number;
  c: Palette;
  onPress: () => void;
  onLongPress: () => void;
}) => {
  const w = useSharedValue(width);
  const on = useSharedValue(focused ? 1 : 0);
  const reduced = useReducedMotion();

  useEffect(() => {
    w.value = reduced ? width : withSpring(width, springs.snappy);
    on.value = withTiming(focused ? 1 : 0, { duration: reduced ? 0 : 180 });
  }, [width, focused, reduced, w, on]);

  const boxStyle = useAnimatedStyle(() => ({ width: w.value }));
  const labelStyle = useAnimatedStyle(() => ({ opacity: on.value }));

  const icon = ICONS[routeName] ?? ICONS.index;
  // Scan is the product's core action: it keeps the accent even when inactive.
  const idle = routeName === "scan" ? c.trufa : c.onPanelMuted;

  return (
    <Animated.View style={boxStyle}>
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={badge > 0 ? `${label}, ${badge}` : label}
        style={styles.item}
        hitSlop={4}
      >
        <View>
          <MaterialCommunityIcons
            name={focused ? icon.on : icon.off}
            size={24}
            color={focused ? c.onTrufa : idle}
          />
          {badge > 0 && (
            <View style={[styles.badge, { backgroundColor: c.lost, borderColor: focused ? c.trufa : c.panel }]} />
          )}
        </View>
        {focused && (
          <Animated.View style={labelStyle}>
            <Text style={[styles.label, { color: c.onTrufa }]} numberOfLines={1}>
              {label}
            </Text>
          </Animated.View>
        )}
      </Pressable>
    </Animated.View>
  );
};

/** Floating ink tab bar with an amber capsule that slides to the active tab. */
const TrufaTabBar = ({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) => {
  const insets = useSafeAreaInsets();
  const { c, mode } = useAppTheme();
  const reduced = useReducedMotion();
  const unread = useUnreadCount();
  const [barWidth, setBarWidth] = useState(0);

  const count = state.routes.length;
  const unit = barWidth > 0 ? (barWidth - PAD * 2) / (count - 1 + ACTIVE_GROW) : 0;
  const capsuleX = useSharedValue(0);

  useEffect(() => {
    const target = state.index * unit;
    capsuleX.value = reduced ? target : withSpring(target, springs.snappy);
  }, [state.index, unit, reduced, capsuleX]);

  const capsuleStyle = useAnimatedStyle(() => ({ transform: [{ translateX: capsuleX.value }] }));
  const barColor = mode === "dark" ? "#17120E" : c.panel;

  return (
    <View style={[styles.wrap, { backgroundColor: c.paper, paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View
        style={[styles.bar, { backgroundColor: barColor, borderColor: c.panelRule, shadowColor: c.shadow }]}
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
        accessibilityRole="tablist"
      >
        {unit > 0 && (
          <Animated.View
            style={[styles.capsule, { width: unit * ACTIVE_GROW, backgroundColor: c.trufa }, capsuleStyle]}
          />
        )}
        {unit > 0 &&
          state.routes.map((route, i) => {
            const focused = state.index === i;
            const { options } = descriptors[route.key];
            const onPress = () => {
              const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) {
                haptics.selection();
                navigateToTab(route.key);
              }
            };
            return (
              <TabItem
                key={route.key}
                focused={focused}
                width={focused ? unit * ACTIVE_GROW : unit}
                label={(options.title as string) ?? route.name}
                routeName={route.name}
                badge={route.name === "notifications" ? unread : 0}
                c={c}
                onPress={onPress}
                onLongPress={() => emitter.emit({ type: "tabLongPress", target: route.key })}
              />
            );
          })}
      </View>
    </View>
  );
};

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TrufaTabBar {...props} />}>
      <Tabs.Screen name="index" options={{ title: "Inicio" }} />
      <Tabs.Screen name="feed" options={{ title: "Comunidad" }} />
      <Tabs.Screen name="scan" options={{ title: "Escanear" }} />
      <Tabs.Screen name="notifications" options={{ title: "Alertas" }} />
      <Tabs.Screen name="profile" options={{ title: "Perfil" }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 20, paddingTop: 8 },
  bar: {
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
    borderWidth: StyleSheet.hairlineWidth,
    padding: PAD,
    flexDirection: "row",
    alignItems: "center",
    shadowOpacity: 0.28,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  capsule: {
    position: "absolute",
    left: PAD,
    top: PAD,
    bottom: PAD,
    borderRadius: BAR_HEIGHT / 2,
  },
  item: {
    height: BAR_HEIGHT - PAD * 2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  label: { fontFamily: fonts.heading, fontSize: 13 },
  badge: {
    position: "absolute",
    top: -1,
    right: -2,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
  },
});
