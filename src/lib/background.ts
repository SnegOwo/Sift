import type { CSSProperties } from "react";

export type BackgroundMode = "preset" | "custom";
export type BackgroundPalette = "capy-rose" | "mono" | "custom";

export interface BackgroundSettings {
  enabled: boolean;
  mode: BackgroundMode;
  sourceImage: string | null;
  processedImage: string | null;
  processedSignature: string;
  dither: boolean;
  cell: number;
  strength: number;
  brightness: number;
  colorCount: number;
  palette: BackgroundPalette;
  customPalette: string;
  tint: string;
  tintOpacity: number;
  darkTintBoost: number;
  glass: number;
  glassBlur: number;
  wallpaperBlur: number;
  wallpaperOpacity: number;
  saturation: number;
  positionX: number;
  positionY: number;
}

export const BACKGROUND_PRESET_IMAGE = "/backgrounds/capy-rose.webp";

export const CAPY_ROSE_PALETTE = [
  "#FDF8F7",
  "#FFFFFF",
  "#EDE8E6",
  "#1A1A1A",
  "#6B6B6B",
  "#CFCFCF",
  "#F3E6BE",
  "#E8D49A",
  "#D9B98A",
  "#F5C6C2",
  "#F4A9A0",
  "#EE8B86",
  "#D9696B",
  "#C4545A",
  "#E5445A",
  "#F58A9B",
  "#D9A09C",
  "#1E1E1E",
  "#F7F3F0",
  "#E4DDD8",
];

const MONO_PALETTE = [
  "#FFFFFF",
  "#E8E8E8",
  "#C9C9C9",
  "#A6A6A6",
  "#808080",
  "#5A5A5A",
  "#343434",
  "#111111",
];

export const PERSONAL_BACKGROUND: BackgroundSettings = {
  enabled: true,
  mode: "preset",
  sourceImage: null,
  processedImage: null,
  processedSignature: "",
  dither: true,
  cell: 4,
  strength: 86,
  brightness: 0.98,
  colorCount: 24,
  palette: "capy-rose",
  customPalette: "",
  tint: "#140b12",
  tintOpacity: 0.14,
  darkTintBoost: 0.06,
  glass: 86,
  glassBlur: 12,
  wallpaperBlur: 0,
  wallpaperOpacity: 1,
  saturation: 1,
  positionX: 45,
  positionY: 35,
};

export const DEFAULT_BACKGROUND: BackgroundSettings = {
  ...PERSONAL_BACKGROUND,
  enabled: false,
};

const STORAGE_KEY = "sift.background.v2";

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function number(value: unknown, fallback: number, min: number, max: number) {
  return typeof value === "number" && Number.isFinite(value)
    ? clamp(value, min, max)
    : fallback;
}

function string(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value : fallback;
}

export function loadBackground(): BackgroundSettings {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as
      | Partial<BackgroundSettings>
      | null;
    if (!stored || typeof stored !== "object") return { ...DEFAULT_BACKGROUND };

    const mode = stored.mode === "custom" ? "custom" : "preset";
    const sourceImage =
      typeof stored.sourceImage === "string" && stored.sourceImage.length > 0
        ? stored.sourceImage
        : null;
    if (mode === "custom" && !sourceImage) {
      return { ...DEFAULT_BACKGROUND };
    }

    return {
      enabled: Boolean(stored.enabled),
      mode,
      sourceImage,
      processedImage:
        typeof stored.processedImage === "string" && stored.processedImage
          ? stored.processedImage
          : null,
      processedSignature:
        typeof stored.processedSignature === "string"
          ? stored.processedSignature
          : "",
      dither: stored.dither !== false,
      cell: number(stored.cell, 4, 2, 10),
      strength: number(stored.strength, 86, 0, 160),
      brightness: number(stored.brightness, 0.98, 0.5, 1.6),
      colorCount: number(stored.colorCount, 24, 4, 32),
      palette:
        stored.palette === "mono" || stored.palette === "custom"
          ? stored.palette
          : "capy-rose",
      customPalette:
        typeof stored.customPalette === "string" ? stored.customPalette : "",
      tint: string(stored.tint, "#140b12"),
      tintOpacity: number(stored.tintOpacity, 0.16, 0, 0.8),
      darkTintBoost: number(stored.darkTintBoost, 0.1, 0, 0.5),
      glass: number(stored.glass, 86, 0, 100),
      glassBlur: number(stored.glassBlur, 12, 0, 30),
      wallpaperBlur: number(stored.wallpaperBlur, 0, 0, 24),
      wallpaperOpacity: number(stored.wallpaperOpacity, 1, 0.1, 1),
      saturation: number(stored.saturation, 1, 0, 1.8),
      positionX: number(stored.positionX, 45, 0, 100),
      positionY: number(stored.positionY, 35, 0, 100),
    };
  } catch {
    return { ...DEFAULT_BACKGROUND };
  }
}

export function saveBackground(background: BackgroundSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(background));
  } catch {
    // A large custom background can exceed storage; keep the live state only.
  }
}

export function activeBackgroundImage(
  background: BackgroundSettings,
): string | null {
  if (!background.enabled) return null;
  if (background.mode === "preset") return BACKGROUND_PRESET_IMAGE;
  return background.processedImage ?? background.sourceImage;
}

export function parseHex(value: string): { r: number; g: number; b: number } | null {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!match) return null;
  const hex =
    match[1].length === 3
      ? match[1]
          .split("")
          .map((character) => `${character}${character}`)
          .join("")
      : match[1];
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16),
  };
}

export function rgba(value: string, alpha: number): string {
  const color = parseHex(value) ?? { r: 20, g: 12, b: 18 };
  return `rgb(${color.r} ${color.g} ${color.b} / ${clamp(alpha, 0, 1)})`;
}

export function targetPalette(
  background: BackgroundSettings,
): string[] {
  if (background.palette === "mono") return MONO_PALETTE;
  if (background.palette === "custom") {
    const colors = background.customPalette
      .split(/[\s,;]+/)
      .map((value) => value.trim())
      .filter((value) => parseHex(value) !== null)
      .map((value) => `#${value.replace(/^#/, "")}`.toUpperCase());
    if (colors.length >= 2) return colors.slice(0, background.colorCount);
  }
  return CAPY_ROSE_PALETTE.slice(0, background.colorCount);
}

export function backgroundAppStyle(
  background: BackgroundSettings,
  theme: "light" | "dark",
): CSSProperties {
  const transparency = clamp(background.glass, 0, 100) / 100;
  const dark = theme === "dark";
  const base = dark
    ? {
        bg: [11, 11, 12],
        deep: [16, 16, 18],
        rail: [15, 15, 17],
        panel: [18, 18, 20],
        card: [22, 22, 24],
        hover: [27, 27, 30],
        active: [31, 31, 34],
      }
    : {
        bg: [255, 255, 255],
        deep: [247, 247, 248],
        rail: [247, 247, 248],
        panel: [251, 251, 252],
        card: [255, 255, 255],
        hover: [248, 248, 249],
        active: [243, 243, 244],
      };

  const color = (rgb: number[], baseAlpha: number, reduction: number) =>
    `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${clamp(
      baseAlpha - transparency * reduction,
      0.58,
      0.96,
    ).toFixed(3)})`;

  return {
    "--bg": color(base.bg, 0.93, 0.2),
    "--bg-deep": color(base.deep, 0.94, 0.2),
    "--rail": color(base.rail, 0.93, 0.22),
    "--panel": color(base.panel, 0.95, 0.2),
    "--card": color(base.card, 0.97, 0.1),
    "--card-hover": color(base.hover, 0.97, 0.1),
    "--card-active": color(base.active, 0.96, 0.1),
    "--main-bg": dark
      ? "rgba(11, 11, 12, 0.84)"
      : "rgba(255, 255, 255, 0.9)",
    "--glass-blur": `${background.glassBlur}px`,
  } as CSSProperties;
}

export function backgroundTint(
  background: BackgroundSettings,
  theme: "light" | "dark",
): string {
  return rgba(
    background.tint,
    background.tintOpacity +
      (theme === "dark" ? background.darkTintBoost : 0),
  );
}

export function wallpaperStyle(
  background: BackgroundSettings,
): CSSProperties {
  const image = activeBackgroundImage(background);
  return {
    backgroundImage: image ? `url("${image}")` : undefined,
    backgroundPosition: `${background.positionX}% ${background.positionY}%`,
    filter: `blur(${background.wallpaperBlur}px) saturate(${background.saturation})`,
    opacity: background.wallpaperOpacity,
    transform: background.wallpaperBlur > 0 ? "scale(1.04)" : "scale(1.01)",
  };
}
