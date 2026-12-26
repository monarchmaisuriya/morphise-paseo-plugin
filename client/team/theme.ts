import { Icon } from "../ui/kit";
import { createElement, useMemo } from "react";
import type { PluginTheme } from "@getpaseo/plugin";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { statusText, useI18n } from "./i18n";

export interface SwarmTheme {
  readonly colors: PluginTheme["colors"];
  readonly isDark: boolean;
  readonly fill: string;
  readonly fillHover: string;
  readonly fillStrong: string;
  readonly field: string;
  readonly line: string;
  readonly faint: string;
  readonly accentTint: string;
  readonly accentBorder: string;
  readonly successTint: string;
  readonly warningTint: string;
  readonly dangerTint: string;
  readonly monoFont: string;
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

function parseRgb(input: string): RgbColor | null {
  const s = input.trim();
  if (s.startsWith("#")) {
    const hex = s.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const r = Number.parseInt(hex[0] + hex[0], 16);
      const g = Number.parseInt(hex[1] + hex[1], 16);
      const b = Number.parseInt(hex[2] + hex[2], 16);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        return { r, g, b };
      }
      return null;
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = Number.parseInt(hex.slice(0, 2), 16);
      const g = Number.parseInt(hex.slice(2, 4), 16);
      const b = Number.parseInt(hex.slice(4, 6), 16);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        return { r, g, b };
      }
      return null;
    }
    return null;
  }

  const rgbMatch = /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)/i.exec(s);
  if (rgbMatch) {
    const r = Number(rgbMatch[1]);
    const g = Number(rgbMatch[2]);
    const b = Number(rgbMatch[3]);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return {
        r: Math.max(0, Math.min(255, Math.round(r))),
        g: Math.max(0, Math.min(255, Math.round(g))),
        b: Math.max(0, Math.min(255, Math.round(b))),
      };
    }
  }
  return null;
}

export function withAlpha(color: string, alpha: number): string {
  const clamped = Math.max(0, Math.min(1, alpha));
  const parsed = parseRgb(color);
  if (!parsed) {
    return color;
  }
  const rounded = Math.round(clamped * 1000) / 1000;
  return `rgba(${parsed.r}, ${parsed.g}, ${parsed.b}, ${rounded})`;
}

export function isDarkColor(color: string): boolean {
  const parsed = parseRgb(color);
  if (!parsed) {
    return false;
  }
  const lum = (0.2126 * parsed.r + 0.7152 * parsed.g + 0.0722 * parsed.b) / 255;
  return lum < 0.5;
}

const MONO_FONT =
  Platform.select({
    ios: "Menlo",
    android: "monospace",
    default: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace',
  }) ?? "monospace";

export function createSwarmTheme(theme: PluginTheme): SwarmTheme {
  const c = theme.colors;
  const isDark = isDarkColor(c.surface0);
  return {
    colors: c,
    isDark,
    fill: withAlpha(c.foreground, isDark ? 0.06 : 0.045),
    fillHover: withAlpha(c.foreground, isDark ? 0.105 : 0.08),
    fillStrong: withAlpha(c.foreground, isDark ? 0.17 : 0.12),
    field: withAlpha(c.foreground, isDark ? 0.065 : 0.045),
    line: withAlpha(c.foreground, isDark ? 0.075 : 0.07),
    faint: withAlpha(c.foregroundMuted, 0.72),
    accentTint: withAlpha(c.accent, isDark ? 0.18 : 0.1),
    accentBorder: withAlpha(c.accent, isDark ? 0.45 : 0.32),
    successTint: withAlpha(c.statusSuccess, isDark ? 0.18 : 0.12),
    warningTint: withAlpha(c.statusWarning, isDark ? 0.18 : 0.13),
    dangerTint: withAlpha(c.statusDanger, isDark ? 0.18 : 0.12),
    monoFont: MONO_FONT,
  };
}

export function useSwarmTheme(theme: PluginTheme): SwarmTheme {
  return useMemo(() => createSwarmTheme(theme), [theme]);
}

export interface StatusDotProps {
  status: "working" | "waiting" | "killed" | string;
  theme: PluginTheme;
  size?: number;
  style?: StyleProp<ViewStyle>;
}

export function StatusDot({ status, theme, size = 8, style }: StatusDotProps) {
  const { t } = useI18n();
  const radius = size / 2;
  let dotStyle: ViewStyle;
  if (status === "working") {
    dotStyle = {
      width: size,
      height: size,
      borderRadius: radius,
      backgroundColor: theme.colors.statusSuccess,
    };
  } else if (status === "waiting") {
    dotStyle = {
      width: size,
      height: size,
      borderRadius: radius,
      backgroundColor: "transparent",
      borderWidth: 1.5,
      borderColor: theme.colors.statusWarning,
    };
  } else if (status === "killed") {
    dotStyle = {
      width: size,
      height: size,
      borderRadius: radius,
      backgroundColor: theme.colors.foregroundMuted,
      opacity: 0.5,
    };
  } else {
    dotStyle = {
      width: size,
      height: size,
      borderRadius: radius,
      backgroundColor: "transparent",
      borderWidth: 1.5,
      borderColor: theme.colors.foregroundMuted,
    };
  }

  return createElement(View, {
    style: [styles.dotBase, dotStyle, style],
    accessibilityLabel: t("status.label", { status: statusText(t, status) }),
  });
}

export type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger";

export interface BadgeProps {
  label: string;
  theme: PluginTheme;
  tone?: BadgeTone;
  mono?: boolean;
  strikethrough?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Badge({
  label,
  theme,
  tone = "neutral",
  mono = false,
  strikethrough = false,
  style,
}: BadgeProps) {
  const st = useSwarmTheme(theme);
  let backgroundColor = st.fill;
  let textColor = st.colors.foregroundMuted;

  if (tone === "accent") {
    backgroundColor = st.accentTint;
    textColor = st.colors.accent;
  } else if (tone === "success") {
    backgroundColor = st.successTint;
    textColor = st.colors.statusSuccess;
  } else if (tone === "warning") {
    backgroundColor = st.warningTint;
    textColor = st.colors.statusWarning;
  } else if (tone === "danger") {
    backgroundColor = st.dangerTint;
    textColor = st.colors.statusDanger;
  }

  const textStyle: StyleProp<TextStyle> = [
    styles.badgeText,
    { color: textColor },
    mono ? { fontFamily: st.monoFont } : null,
    strikethrough ? styles.strikethrough : null,
  ];

  return createElement(
    View,
    { style: [styles.badge, { backgroundColor }, style] },
    createElement(Text, { style: textStyle, numberOfLines: 1 }, label),
  );
}

export interface CompactSwitchProps {
  value: boolean;
  onValueChange: (next: boolean) => void;
  label: string;
  theme: PluginTheme;
  disabled?: boolean;
}

export function CompactSwitch({
  value,
  onValueChange,
  label,
  theme,
  disabled = false,
}: CompactSwitchProps) {
  const st = useSwarmTheme(theme);
  return createElement(
    Pressable,
    {
      onPress: () => {
        if (!disabled) {
          onValueChange(!value);
        }
      },
      disabled,
      accessibilityRole: "switch",
      accessibilityState: { checked: value, disabled },
      accessibilityLabel: label,
      style: ({ pressed }) => [
        styles.switchWrap,
        pressed && !disabled ? { opacity: 0.8 } : null,
        disabled ? { opacity: 0.45 } : null,
      ],
    },
    createElement(
      View,
      {
        style: [
          styles.switchTrack,
          {
            backgroundColor: value ? st.colors.foreground : st.fillStrong,
          },
        ],
      },
      createElement(View, {
        style: [
          styles.switchThumb,
          {
            backgroundColor: st.colors.surface0,
            transform: [{ translateX: value ? 10 : 0 }],
          },
        ],
      }),
    ),
    createElement(
      Text,
      {
        style: [
          styles.switchLabel,
          { color: value ? st.colors.foreground : st.colors.foregroundMuted },
        ],
        numberOfLines: 1,
      },
      label,
    ),
  );
}

export interface EmptyBoxProps {
  icon?: string;
  title: string;
  body?: string;
  theme: PluginTheme;
  action?: {
    label: string;
    onPress: () => void;
  };
  style?: StyleProp<ViewStyle>;
}

export function EmptyBox({ icon, title, body, theme, action, style }: EmptyBoxProps) {
  const st = useSwarmTheme(theme);
  return createElement(
    View,
    { style: [styles.emptyWrap, style] },
    icon
      ? createElement(
          View,
          { style: [styles.emptyIconWrap, { backgroundColor: st.fill }] },
          createElement(Icon, { name: icon, size: 18, color: st.colors.foregroundMuted }),
        )
      : null,
    createElement(Text, { style: [styles.emptyTitle, { color: st.colors.foreground }] }, title),
    body
      ? createElement(
          Text,
          { style: [styles.emptyBody, { color: st.colors.foregroundMuted }] },
          body,
        )
      : null,
    action
      ? createElement(
          Pressable,
          {
            onPress: action.onPress,
            style: ({ pressed }) => [
              styles.emptyAction,
              { backgroundColor: pressed ? st.fillStrong : st.fill },
            ],
          },
          createElement(
            Text,
            { style: [styles.emptyActionText, { color: st.colors.foreground }] },
            action.label,
          ),
        )
      : null,
  );
}

/** `provider/vendor/model` as `provider/model`. A swarm can run one model on two providers. */
export function formatShortModel(model: string): string {
  const parts = model.trim().split("/");
  return parts.length > 2 ? `${parts[0]}/${parts.at(-1)}` : parts.join("/");
}

const styles = StyleSheet.create({
  dotBase: {
    flexShrink: 0,
  },
  badge: {
    height: 18,
    paddingHorizontal: 6,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "500",
    lineHeight: 14,
  },
  strikethrough: {
    textDecorationLine: "line-through",
  },
  switchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 2,
  },
  switchTrack: {
    width: 24,
    height: 14,
    borderRadius: 999,
    padding: 2,
    justifyContent: "center",
  },
  switchThumb: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  switchLabel: {
    fontSize: 12,
    fontWeight: "500",
  },
  emptyWrap: {
    width: "100%",
    paddingVertical: 36,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  emptyIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
  },
  emptyBody: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
    maxWidth: 320,
  },
  emptyAction: {
    marginTop: 6,
    height: 28,
    paddingHorizontal: 12,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyActionText: {
    fontSize: 12,
    fontWeight: "500",
  },
});
