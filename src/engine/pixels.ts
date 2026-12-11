import { isNeutralGrade, type ColorGrade } from '../domain/filters';

const HUE_CENTERS = [0, 30, 60, 120, 180, 220, 275, 320, 360] as const;

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) * 0.5;
  const d = max - min;
  if (d < 1e-5) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

function hueToRgb(p: number, q: number, t: number) {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 0.5) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

function hslToRgb(hDeg: number, s: number, l: number): [number, number, number] {
  if (s <= 1e-5) return [l, l, l];
  const h = (((hDeg % 360) + 360) % 360) / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hueToRgb(p, q, h + 1 / 3), hueToRgb(p, q, h), hueToRgb(p, q, h - 1 / 3)];
}

function hashNoise(x: number, y: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return (n - Math.floor(n)) * 2 - 1;
}

export function transformPixels(
  data: Uint8ClampedArray,
  g: ColorGrade,
  width = 0,
  height = 0,
  rowOffset = 0,
) {
  if (isNeutralGrade(g)) return data;

  const exp = 2 ** g.exposure;
  const contrast = 1 + g.contrast / 100;
  const satVal = g.saturation / 100;
  const vibVal = g.vibrance / 100;
  const temp = g.temperature / 100;
  const tint = g.tint / 100;
  const shAmt = (g.shadows / 100) * 0.22;
  const hiAmt = (g.highlights / 100) * 0.22;
  const blAmt = (g.blacks / 100) * 0.12;
  const whAmt = (g.whites / 100) * 0.12;
  const sc = (g.sCurve / 100) * 0.55;
  const fade = (g.fade / 100) * 0.14;
  const vig = g.vignette / 100;
  const grain = (g.grain / 100) * 0.09;
  const hasHsl = g.hsl.some(([h, s, l]) => h !== 0 || s !== 0 || l !== 0);
  const hasSplit =
    g.shadowTint[0] !== 0 ||
    g.shadowTint[1] !== 0 ||
    g.shadowTint[2] !== 0 ||
    g.highlightTint[0] !== 0 ||
    g.highlightTint[1] !== 0 ||
    g.highlightTint[2] !== 0;
  const bal = Math.max(0.15, Math.min(0.85, 0.5 - g.splitBalance * 0.3));
  const hasSpatial = width > 0 && height > 0 && (vig !== 0 || grain > 0);
  const aspect = width > 0 && height > 0 ? height / width : 1;

  for (let i = 0; i < data.length; i += 4) {
    // 1. Linear exposure + shadows/highlights
    let r = (data[i] / 255) ** 2.2 * exp;
    let grn = (data[i + 1] / 255) ** 2.2 * exp;
    let b = (data[i + 2] / 255) ** 2.2 * exp;

    const lLin = clamp01(0.2126 * r + 0.7152 * grn + 0.0722 * b);
    const shift = shAmt * (1 - lLin) * (1 - lLin) + hiAmt * lLin * lLin;
    r = Math.max(0, r + shift) ** (1 / 2.2);
    grn = Math.max(0, grn + shift) ** (1 / 2.2);
    b = Math.max(0, b + shift) ** (1 / 2.2);

    // 2. White balance (Temperature + Tint)
    r += temp * 0.08 + tint * 0.04;
    grn += temp * 0.015 - tint * 0.06;
    b += -temp * 0.08 + tint * 0.04;

    // 3. Blacks & Whites
    if (blAmt !== 0 || whAmt !== 0) {
      const lWb = clamp01(0.2126 * r + 0.7152 * grn + 0.0722 * b);
      const wbShift = blAmt * (1 - lWb) ** 3 + whAmt * lWb ** 3;
      r += wbShift;
      grn += wbShift;
      b += wbShift;
    }

    // 4. Contrast, S-Curve, Fade
    r = (r - 0.5) * contrast + 0.5;
    grn = (grn - 0.5) * contrast + 0.5;
    b = (b - 0.5) * contrast + 0.5;

    r = clamp01(r);
    grn = clamp01(grn);
    b = clamp01(b);

    if (sc !== 0) {
      const sr = r * r * (3 - 2 * r);
      const sg = grn * grn * (3 - 2 * grn);
      const sb = b * b * (3 - 2 * b);
      r = r + (sr - r) * sc;
      grn = grn + (sg - grn) * sc;
      b = b + (sb - b) * sc;
    }

    if (fade > 0) {
      r = r * (1 - fade) + fade;
      grn = grn * (1 - fade) + fade;
      b = b * (1 - fade) + fade;
    }

    // 5. 8-Band Selective HSL
    if (hasHsl) {
      const [h, s, l] = rgbToHsl(clamp01(r), clamp01(grn), clamp01(b));
      if (s > 0.002) {
        let idx = 0;
        for (let k = 0; k < 8; k++) {
          if (h >= HUE_CENTERS[k] && h <= HUE_CENTERS[k + 1]) {
            idx = k;
            break;
          }
        }
        const nextIdx = (idx + 1) % 8;
        const t = (h - HUE_CENTERS[idx]) / (HUE_CENTERS[idx + 1] - HUE_CENTERS[idx]);
        const w = t * t * (3 - 2 * t);
        const b0 = g.hsl[idx];
        const b1 = g.hsl[nextIdx];
        const dH = b0[0] + (b1[0] - b0[0]) * w;
        const dS = b0[1] + (b1[1] - b0[1]) * w;
        const dL = b0[2] + (b1[2] - b0[2]) * w;

        const nh = (h + dH + 360) % 360;
        const ns = clamp01(s * (1 + dS));
        const nl = clamp01(l + dL * 0.25 * s * (1 - Math.abs(2 * l - 1)));
        [r, grn, b] = hslToRgb(nh, ns, nl);
      }
    }

    // 6. Vibrance & Global Saturation
    if (vibVal !== 0) {
      const maxC = Math.max(r, grn, b);
      const minC = Math.min(r, grn, b);
      const curSat = maxC - minC;
      const grey = 0.2126 * r + 0.7152 * grn + 0.0722 * b;
      const vf = 1 + vibVal * (1 - curSat) * 0.85;
      r = grey + (r - grey) * vf;
      grn = grey + (grn - grey) * vf;
      b = grey + (b - grey) * vf;
    }

    if (satVal !== 0) {
      const grey = 0.2126 * r + 0.7152 * grn + 0.0722 * b;
      const sf = 1 + satVal;
      r = grey + (r - grey) * sf;
      grn = grey + (grn - grey) * sf;
      b = grey + (b - grey) * sf;
    }

    // 7. Split Toning
    if (hasSplit) {
      const lum = clamp01(0.2126 * r + 0.7152 * grn + 0.0722 * b);
      const shW = clamp01((bal - lum) / bal) ** 2 * 0.45;
      const hiW = clamp01((lum - bal) / (1 - bal)) ** 2 * 0.45;
      r += g.shadowTint[0] * shW + g.highlightTint[0] * hiW;
      grn += g.shadowTint[1] * shW + g.highlightTint[1] * hiW;
      b += g.shadowTint[2] * shW + g.highlightTint[2] * hiW;
    }

    // 8. Monochrome Channel Mixer
    if (g.bwMix > 0) {
      const bw =
        clamp01(r) * g.bwWeights[0] +
        clamp01(grn) * g.bwWeights[1] +
        clamp01(b) * g.bwWeights[2];
      r = r + (bw - r) * g.bwMix;
      grn = grn + (bw - grn) * g.bwMix;
      b = b + (bw - b) * g.bwMix;
    }

    // 9. Vignette & Film Grain
    if (hasSpatial) {
      const px = (i >> 2) % width;
      const py = rowOffset + Math.floor((i >> 2) / width);
      const u = (px + 0.5) / width;
      const v = (py + 0.5) / height;

      if (vig !== 0) {
        const dx = (u - 0.5) * 1.414;
        const dy = (v - 0.5) * 1.414;
        const dist = Math.hypot(dx, dy);
        const mask = smoothstep(0.35, 1.15, dist);
        if (vig > 0) {
          const factor = 1 - vig * 0.58 * mask;
          r *= factor;
          grn *= factor;
          b *= factor;
        } else {
          const lift = -vig * 0.35 * mask;
          r = r + (1 - r) * lift;
          grn = grn + (1 - grn) * lift;
          b = b + (1 - b) * lift;
        }
      }

      if (grain > 0) {
        const lum = clamp01(0.2126 * r + 0.7152 * grn + 0.0722 * b);
        const midW = 1 - Math.abs(2 * lum - 1);
        const n = hashNoise(Math.floor(u * 1200), Math.floor(v * 1200 * aspect));
        const delta = n * grain * (0.35 + 0.65 * midW);
        r += delta;
        grn += delta;
        b += delta;
      }
    }

    data[i] = clamp01(r) * 255;
    data[i + 1] = clamp01(grn) * 255;
    data[i + 2] = clamp01(b) * 255;
  }

  return data;
}
