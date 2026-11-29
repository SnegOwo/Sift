const BAYER = [
  [0, 32, 8, 40, 2, 34, 10, 42],
  [48, 16, 56, 24, 50, 18, 58, 26],
  [12, 44, 4, 36, 14, 46, 6, 38],
  [60, 28, 52, 20, 62, 30, 54, 22],
  [3, 35, 11, 43, 1, 33, 9, 41],
  [51, 19, 59, 27, 49, 17, 57, 25],
  [15, 47, 7, 39, 13, 45, 5, 37],
  [63, 31, 55, 23, 61, 29, 53, 21],
].map((row) => row.map((value) => value / 64 - 0.5));

const WEIGHTS = [0.3, 0.59, 0.11];

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function srgbToLinear(value: number): number {
  const channel = value / 255;
  return channel <= 0.04045
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4;
}

function hexToRgb(value: string): [number, number, number] | null {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!match) return null;
  const hex =
    match[1].length === 3
      ? match[1]
          .split("")
          .map((character) => `${character}${character}`)
          .join("")
      : match[1];
  return [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
  ];
}

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("That image could not be read."));
    image.src = source;
  });
}

function drawCover(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  width: number,
  height: number,
) {
  const scale = Math.max(width / image.width, height / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  context.drawImage(
    image,
    (width - drawWidth) / 2,
    (height - drawHeight) / 2,
    drawWidth,
    drawHeight,
  );
}

function exportCanvas(canvas: HTMLCanvasElement): string {
  const webp = canvas.toDataURL("image/webp", 0.9);
  return webp.startsWith("data:image/webp")
    ? webp
    : canvas.toDataURL("image/png");
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("That image could not be read."));
    reader.readAsDataURL(file);
  });
}

/** Normalize an upload once so it is small enough to persist locally. */
export async function normalizeImage(source: string): Promise<string> {
  const image = await loadImage(source);
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = 900;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available.");
  context.imageSmoothingQuality = "high";
  drawCover(context, image, canvas.width, canvas.height);
  return exportCanvas(canvas);
}

export interface DitherOptions {
  cell: number;
  strength: number;
  brightness: number;
  palette: string[];
  dither: boolean;
}

/**
 * A browser port of the 8x8 Bayer ordered dither used by the T3 theme
 * injector. It renders a small indexed image and scales it with nearest
 * neighbour so each palette cell stays a crisp block.
 */
export async function ditherImage(
  source: string,
  options: DitherOptions,
): Promise<string> {
  const cell = Math.round(clamp(options.cell, 2, 10));
  const workWidth = Math.max(160, Math.round(1600 / cell));
  const workHeight = Math.max(90, Math.round(900 / cell));
  const image = await loadImage(source);

  const work = document.createElement("canvas");
  work.width = workWidth;
  work.height = workHeight;
  const workContext = work.getContext("2d", { willReadFrequently: true });
  if (!workContext) throw new Error("Canvas is not available.");
  workContext.imageSmoothingQuality = "high";
  drawCover(workContext, image, workWidth, workHeight);
  const frame = workContext.getImageData(0, 0, workWidth, workHeight);

  const palette = options.palette
    .map(hexToRgb)
    .filter((entry): entry is [number, number, number] => entry !== null)
    .slice(0, 32);
  if (palette.length < 2) {
    palette.push([0, 0, 0], [255, 255, 255]);
  }
  const linear = palette.map(([r, g, b]) => [
    srgbToLinear(r),
    srgbToLinear(g),
    srgbToLinear(b),
  ]);
  const threshold = options.dither
    ? clamp(options.strength, 0, 160)
    : 0;
  const brightness = clamp(options.brightness, 0.5, 1.6);

  for (let y = 0; y < workHeight; y += 1) {
    const row = BAYER[y & 7];
    for (let x = 0; x < workWidth; x += 1) {
      const index = (y * workWidth + x) * 4;
      const offset = row[x & 7] * threshold;
      const r = clamp(frame.data[index] * brightness + offset, 0, 255);
      const g = clamp(frame.data[index + 1] * brightness + offset, 0, 255);
      const b = clamp(frame.data[index + 2] * brightness + offset, 0, 255);
      const lr = srgbToLinear(r);
      const lg = srgbToLinear(g);
      const lb = srgbToLinear(b);

      let best = 0;
      let bestDistance = Infinity;
      for (let paletteIndex = 0; paletteIndex < palette.length; paletteIndex += 1) {
        const value = linear[paletteIndex];
        const dr = lr - value[0];
        const dg = lg - value[1];
        const db = lb - value[2];
        const distance =
          dr * dr * WEIGHTS[0] + dg * dg * WEIGHTS[1] + db * db * WEIGHTS[2];
        if (distance < bestDistance) {
          bestDistance = distance;
          best = paletteIndex;
        }
      }

      const color = palette[best];
      frame.data[index] = color[0];
      frame.data[index + 1] = color[1];
      frame.data[index + 2] = color[2];
      frame.data[index + 3] = 255;
    }
  }

  workContext.putImageData(frame, 0, 0);
  const output = document.createElement("canvas");
  output.width = 1600;
  output.height = 900;
  const outputContext = output.getContext("2d");
  if (!outputContext) throw new Error("Canvas is not available.");
  outputContext.imageSmoothingEnabled = false;
  outputContext.drawImage(work, 0, 0, output.width, output.height);
  return exportCanvas(output);
}
