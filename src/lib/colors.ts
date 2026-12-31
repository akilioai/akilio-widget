type Rgb = [number, number, number];

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
const INK: Rgb = [24, 24, 27];
/** WCAG AA minimum for normal-size text. */
const MIN_CONTRAST = 4.5;

function parseColor(value: string | undefined): Rgb | null {
  const text = value?.trim() || '';
  const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(text)?.[1];
  if (hex) {
    const full = hex.length === 3 ? hex.replace(/./g, '$&$&') : hex;
    return [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16)) as Rgb;
  }
  const rgb = /^rgb\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*\)$/i.exec(
    text
  );
  if (!rgb) return null;
  return rgb.slice(1).map((part) => Math.min(255, Number(part))) as Rgb;
}

function toHex(color: Rgb): string {
  return `#${color
    .map((part) => Math.round(part).toString(16).padStart(2, '0'))
    .join('')}`;
}

function mix(color: Rgb, other: Rgb, amount: number): Rgb {
  return color.map(
    (part, index) => part * (1 - amount) + other[index] * amount
  ) as Rgb;
}

function luminance(color: Rgb): number {
  const [red, green, blue] = color.map((part) => {
    const channel = part / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first: Rgb, second: Rgb): number {
  const [low, high] = [luminance(first), luminance(second)].sort(
    (a, b) => a - b
  );
  return (high + 0.05) / (low + 0.05);
}

export function contrastRatio(first: string, second: string): number {
  const [a, b] = [parseColor(first), parseColor(second)];
  return a && b ? contrast(a, b) : 0;
}

/** Move a color toward `target` only as far as readable text requires. */
function readableOn(color: Rgb, surface: Rgb, tint: number, target: Rgb): Rgb {
  const backgrounds = [surface, mix(surface, color, tint)];
  for (let step = 0; step <= 20; step += 1) {
    const candidate = mix(color, target, step / 20);
    // Rounding to hex must not push the result below the threshold.
    if (
      backgrounds.every(
        (background) => contrast(candidate, background) >= MIN_CONTRAST + 0.05
      )
    )
      return candidate;
  }
  return target;
}

export interface ReadableColors {
  /** Text and icons placed on the brand color. */
  foreground: string;
  hover: string;
  /** End of the customer-message gradient. */
  bubbleEnd: string;
  /** Brand-colored text placed on the widget's own surfaces. */
  textOnLight: string;
  textOnDark: string;
}

/**
 * Derive readable companions for any brand color. Configured colors are kept
 * when they are readable. Returns null for formats that cannot be measured.
 */
export function readableColors(options: {
  primary: string;
  foreground?: string;
  hover?: string;
  accent?: string;
}): ReadableColors | null {
  const primary = parseColor(options.primary);
  if (!primary) return null;
  const preferred = parseColor(options.foreground) || WHITE;
  // White or black always reaches the minimum, so a match is guaranteed.
  const foreground =
    [preferred, WHITE, INK, BLACK].find(
      (color) => contrast(color, primary) >= MIN_CONTRAST
    ) || BLACK;
  // Moving away from the text color can only improve its contrast.
  const away: Rgb = luminance(foreground) > luminance(primary) ? BLACK : WHITE;
  const strong = mix(primary, away, 0.14);
  const keep = (value: string | undefined) => {
    const color = parseColor(value);
    return color && contrast(foreground, color) >= MIN_CONTRAST
      ? value!
      : toHex(strong);
  };
  return {
    foreground: toHex(foreground),
    hover: keep(options.hover),
    bubbleEnd: keep(options.accent),
    // The backgrounds are the strongest brand tints used behind this text.
    textOnLight: toHex(readableOn(primary, WHITE, 0.12, INK)),
    textOnDark: toHex(readableOn(primary, INK, 0.22, WHITE)),
  };
}
