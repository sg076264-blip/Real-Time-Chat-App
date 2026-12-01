/* =========================================================
   CHATZO — Sent message colour presets & contrast helpers
   Shared by the chat surface (App.jsx) and Settings.
   ========================================================= */

export const DEFAULT_SENT_MESSAGE_COLOR = "#2E4A41";

export const SENT_MESSAGE_COLORS = [
  { key: "terracotta", label: "Terracotta", value: "#E85D4A" },
  { key: "forest-green", label: "Forest Green", value: "#315B46" },
  { key: "deep-forest", label: "Deep Forest", value: "#19392F" },
  { key: "sage-green", label: "Sage Green", value: "#84A98C" },
  { key: "royal-blue", label: "Royal Blue", value: "#2457FF" },
  { key: "indigo", label: "Indigo", value: "#4F46E5" },
  { key: "emerald", label: "Emerald", value: "#10B981" },
  { key: "teal", label: "Teal", value: "#008080" },
  { key: "deep-navy", label: "Deep Navy", value: "#1E3A5F" },
  { key: "slate", label: "Slate", value: "#475569" },
  { key: "plum", label: "Plum", value: "#7046A8" },
  { key: "graphite", label: "Graphite", value: "#374151" },
];

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export function isValidHexColor(value) {
  return typeof value === "string" && HEX_COLOR.test(value.trim());
}

export function normalizeSentMessageColor(value) {
  return isValidHexColor(value) ? value.trim() : DEFAULT_SENT_MESSAGE_COLOR;
}

function hexToRgb(hex) {
  const normalized = normalizeSentMessageColor(hex).replace("#", "");
  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16),
  };
}

function channelLuminance(channel) {
  const srgb = channel / 255;
  return srgb <= 0.03928
    ? srgb / 12.92
    : Math.pow((srgb + 0.055) / 1.055, 2.4);
}

function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  return (
    0.2126 * channelLuminance(r) +
    0.7152 * channelLuminance(g) +
    0.0722 * channelLuminance(b)
  );
}

export function getContrastRatio(background, foreground) {
  const bg = relativeLuminance(background);
  const fg = relativeLuminance(foreground);
  const lighter = Math.max(bg, fg);
  const darker = Math.min(bg, fg);
  return (lighter + 0.05) / (darker + 0.05);
}

const WHITE = "#FFFFFF";
const INK = "#1A1A1A";

/**
 * Pick a readable foreground for a bubble colour.
 *
 * The default Terracotta is specified with white text, and saturated/dark
 * presets naturally keep white. Only genuinely light backgrounds (Emerald,
 * Sage Green) fall back to dark ink. This keeps white-on-brand as the primary
 * treatment while never producing unreadable text for a light custom colour.
 */
export function getReadableTextColor(background) {
  const color = normalizeSentMessageColor(background);

  if (color.toLowerCase() === DEFAULT_SENT_MESSAGE_COLOR.toLowerCase()) {
    return WHITE;
  }

  const whiteContrast = getContrastRatio(color, WHITE);
  const inkContrast = getContrastRatio(color, INK);

  // Prefer white when it is still comfortably readable (3:1+). Otherwise use
  // whichever option has the stronger contrast.
  if (whiteContrast >= 3) return WHITE;
  return inkContrast >= whiteContrast ? INK : WHITE;
}
