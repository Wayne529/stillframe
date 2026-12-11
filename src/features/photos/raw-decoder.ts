import type { Metadata } from '../../domain/model';
import type LibRaw from 'libraw-wasm';
import type { LibRawImageData, LibRawMetadata } from 'libraw-wasm';

const MAX_DECODED_PIXELS = 32e6;

let instance: LibRaw | null = null;

async function getDecoder(): Promise<LibRaw> {
  if (!instance) {
    const { default: LibRawCtor } = await import('libraw-wasm');
    instance = new LibRawCtor();
  }
  return instance;
}

function resetDecoder() {
  try {
    instance?.dispose();
  } catch {
    /* ignore */
  }
  instance = null;
}

function formatExifDate(d?: Date): string {
  if (!(d instanceof Date) || !Number.isFinite(d.getTime()) || d.getTime() <= 0) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}:${pad(d.getMonth() + 1)}:${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function mapRawMetadata(meta?: LibRawMetadata): Metadata {
  const num = (v?: number) =>
    typeof v === 'number' && Number.isFinite(v) && v > 0
      ? String(Math.round(v * 100) / 100)
      : '';
  const shutterVal = meta?.shutter ?? 0;
  const shutter =
    Number.isFinite(shutterVal) && shutterVal > 0
      ? shutterVal < 1
        ? `1/${Math.round(1 / shutterVal)}`
        : String(Math.round(shutterVal * 100) / 100)
      : '';
  const isoVal = meta?.iso_speed ?? 0;
  const iso = Number.isFinite(isoVal) && isoVal > 0 ? String(Math.round(isoVal)) : '';
  const lens = (meta?.lens?.Lens || meta?.lens?.makernotes?.Lens || '').trim();

  return {
    make: (meta?.camera_make || meta?.normalized_make || '').trim(),
    model: (meta?.camera_model || meta?.normalized_model || '').trim(),
    lens,
    focal: num(meta?.focal_len),
    aperture: num(meta?.aperture),
    shutter,
    iso,
    date: formatExifDate(meta?.timestamp),
  };
}

export function rawPixelsToRgba(img: LibRawImageData): Uint8ClampedArray {
  const { width, height, colors, bits, data } = img;
  const count = width * height;
  const rgba = new Uint8ClampedArray(count * 4);
  const shift = bits > 8 ? bits - 8 : 0;

  if (colors === 3) {
    for (let i = 0, p = 0, q = 0; i < count; i++, p += 3, q += 4) {
      rgba[q] = data[p] >> shift;
      rgba[q + 1] = data[p + 1] >> shift;
      rgba[q + 2] = data[p + 2] >> shift;
      rgba[q + 3] = 255;
    }
  } else if (colors === 4) {
    for (let i = 0, p = 0; i < count * 4; i += 4, p += 4) {
      rgba[i] = data[p] >> shift;
      rgba[i + 1] = data[p + 1] >> shift;
      rgba[i + 2] = data[p + 2] >> shift;
      rgba[i + 3] = 255;
    }
  } else {
    for (let i = 0, q = 0; i < count; i++, q += 4) {
      const v = data[i] >> shift;
      rgba[q] = v;
      rgba[q + 1] = v;
      rgba[q + 2] = v;
      rgba[q + 3] = 255;
    }
  }
  return rgba;
}

async function rgbaToPngBlob(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Promise<{ blob: Blob; width: number; height: number }> {
  const imageData = new ImageData(new Uint8ClampedArray(rgba), width, height);
  const needsScale = width * height > MAX_DECODED_PIXELS;
  const scale = needsScale ? Math.sqrt(MAX_DECODED_PIXELS / (width * height)) : 1;
  const outW = Math.max(1, Math.round(width * scale));
  const outH = Math.max(1, Math.round(height * scale));

  if (typeof OffscreenCanvas !== 'undefined') {
    const src = new OffscreenCanvas(width, height);
    src.getContext('2d')!.putImageData(imageData, 0, 0);
    if (!needsScale) {
      const blob = await src.convertToBlob({ type: 'image/png' });
      return { blob, width, height };
    }
    const dst = new OffscreenCanvas(outW, outH);
    const ctx = dst.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, outW, outH);
    const blob = await dst.convertToBlob({ type: 'image/png' });
    return { blob, width: outW, height: outH };
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.putImageData(imageData, 0, 0);
  const target = needsScale ? document.createElement('canvas') : canvas;
  if (needsScale) {
    target.width = outW;
    target.height = outH;
    const ctx = target.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, 0, 0, outW, outH);
  }
  const blob = await new Promise<Blob>((resolve, reject) =>
    target.toBlob((b) => (b ? resolve(b) : reject(new Error('RAW 图像编码失败'))), 'image/png'),
  );
  return { blob, width: outW, height: outH };
}

export async function decodeRawFile(file: File): Promise<{
  file: File;
  width: number;
  height: number;
  metadata: Metadata;
}> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const decoder = await getDecoder();
  try {
    await decoder.open(bytes, {
      useCameraWb: true,
      outputColor: 1, // sRGB
      outputBps: 8,
      userQual: 3, // AHD demosaic
      highlight: 2, // Blend highlight recovery
      userFlip: -1, // Respect camera orientation
    });
    const [meta, rawImg] = await Promise.all([decoder.metadata(true), decoder.imageData()]);
    if (!rawImg || !rawImg.width || !rawImg.height) {
      throw new Error('RAW 解码结果为空，暂不支持此相机压缩格式');
    }
    const rgba = rawPixelsToRgba(rawImg);
    const { blob, width, height } = await rgbaToPngBlob(rgba, rawImg.width, rawImg.height);
    const decodedFile = new File([blob], file.name, {
      type: 'image/png',
      lastModified: file.lastModified,
    });
    return {
      file: decodedFile,
      width,
      height,
      metadata: mapRawMetadata(meta),
    };
  } catch (e) {
    resetDecoder();
    throw new Error(`RAW 解码失败（${e instanceof Error ? e.message : '不支持的压缩格式'}）`, {
      cause: e,
    });
  }
}
