import { describe, it, expect } from 'vitest';
import {
  createDocument,
  reflow,
  textFor,
  documentSchema,
  templates,
  tone,
} from '../src/domain/model';
import { transformPixels } from '../src/engine/pixels';
describe('editable template contract', () => {
  it('every default node remains within the paper, landscape and portrait', () => {
    for (const t of templates)
      for (const [w, h] of [
        [6000, 4000],
        [4000, 6000],
      ]) {
        const d = createDocument(w, h, t.id);
        expect(documentSchema.safeParse(d).success).toBe(true);
        for (const n of d.nodes) {
          expect(n.x + n.width).toBeLessThanOrEqual(d.width + 1);
          expect(n.y + n.height).toBeLessThanOrEqual(d.height + 1);
        }
      }
  });
  it('reflows footer positions while retaining manual offsets and dynamic bindings', () => {
    const d = createDocument(6000, 4000);
    d.nodes.find((n) => n.id === 'signature')!.x = 643;
    const result = reflow(d, 4000, 6000);
    expect(result.nodes.find((n) => n.id === 'signature')!.x).toBe(643);
    expect(
      result.nodes.find((n) => n.id === 'signature')!.y -
        d.nodes.find((n) => n.id === 'signature')!.y,
    ).toBeCloseTo(result.height - d.height);
    const n = result.nodes.find((n) => n.id === 'parameters')!;
    expect(
      textFor(n, {
        make: '',
        model: '',
        lens: '',
        focal: '',
        aperture: '',
        shutter: '',
        iso: '200',
        date: '',
      }),
    ).toBe('ISO 200');
  });
  it('zero preset strength retains manual adjustments', () => {
    const d = createDocument(100, 100);
    d.filter = 'mist';
    d.strength = 0;
    d.adjustments.exposure = 0.7;
    expect(tone(d).exposure).toBe(0.7);
    expect(tone(d).contrast).toBe(0);
  });
  it('neutral pixel processing retains alpha and original color', () => {
    const pixels = new Uint8ClampedArray([20, 80, 140, 128]);
    const d = createDocument(10, 10);
    expect([...transformPixels(pixels, tone(d))]).toEqual([20, 80, 140, 128]);
  });
});

describe('photographic metadata display', () => {
  it('formats individual and combined bindings and hides absent or disabled fields', () => {
    const d = createDocument(6000, 4000);
    const node = d.nodes.find((n) => n.id === 'parameters')!;
    const metadata = {
      make: 'NIKON CORPORATION',
      model: 'D800',
      lens: '85mm f/1.8',
      focal: '85',
      aperture: '5.6',
      shutter: '1/320',
      iso: '100',
      date: '',
    };
    expect(textFor(node, metadata)).toBe('85mm    ƒ/5.6    1/320s    ISO 100');
    expect(textFor(node, metadata, ['aperture', 'iso'])).toBe('ƒ/5.6    ISO 100');
    expect(textFor({ ...node, binding: 'iso' }, metadata)).toBe('ISO 100');
    expect(textFor(node, { ...metadata, focal: '', aperture: '', iso: '', shutter: '' })).toBe('');
  });
});

describe('switching frames in one editing session', () => {
  it('preserves filters, display fields, signature and personal assets, keeping them on the new paper', async () => {
    const { switchTemplate, makeNode } = await import('../src/domain/model');
    const current = createDocument(6000, 4000, 'classic');
    current.filter = 'warm';
    current.strength = 65;
    current.adjustments.exposure = 0.5;
    current.metadataFields = ['iso'];
    current.nodes.find((n) => n.id === 'signature')!.text = '摄影师';
    const logo = makeNode('personal-logo', 'image', '签名图', 900, current.height - 80, 60, 60);
    logo.assetId = 'asset-1';
    logo.anchor = 'footer';
    current.nodes.push(logo);
    const next = switchTemplate(current, 6000, 4000, 'overlay');
    expect(next.template).toBe('overlay');
    expect(next.filter).toBe('warm');
    expect(next.strength).toBe(65);
    expect(next.adjustments.exposure).toBe(0.5);
    expect(next.metadataFields).toEqual(['iso']);
    expect(next.nodes.find((n) => n.id === 'signature')!.text).toBe('摄影师');
    const retained = next.nodes.find((n) => n.id === 'personal-logo')!;
    expect(retained.assetId).toBe('asset-1');
    expect(retained.y + retained.height).toBeLessThanOrEqual(next.height);
    expect(current.template).toBe('classic');
  });
});

describe('professional color grading and filter presets', () => {
  it('parses legacy 6-field adjustments with zero defaults for new fields', () => {
    const d = createDocument(1000, 800);
    const legacy = {
      ...d,
      adjustments: {
        exposure: 0.2,
        contrast: 10,
        highlights: -15,
        shadows: 12,
        temperature: 5,
        saturation: -8,
      },
    };
    const parsed = documentSchema.safeParse(legacy);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.adjustments.tint).toBe(0);
      expect(parsed.data.adjustments.vibrance).toBe(0);
      expect(parsed.data.adjustments.fade).toBe(0);
      expect(parsed.data.adjustments.grain).toBe(0);
      expect(parsed.data.adjustments.vignette).toBe(0);
    }
  });

  it('applies Japanese airy fade and cool shadow split-toning while preserving alpha', () => {
    const d = createDocument(100, 100);
    d.filter = 'jp-air';
    d.strength = 100;
    const black = new Uint8ClampedArray([0, 0, 0, 200]);
    const out = transformPixels(black, tone(d), 1, 1, 0);
    expect(out[3]).toBe(200);
    // Lifted black (fade) + cool cyan/blue shadow bias => blue > red and > 0
    expect(out[2]).toBeGreaterThan(out[0]);
    expect(out[0]).toBeGreaterThan(0);
  });

  it('applies landscape clear blue-sky darkening and monochrome channel mixing', () => {
    const sky = new Uint8ClampedArray([70, 140, 220, 255]);
    const dClear = createDocument(100, 100);
    dClear.filter = 'ls-clear';
    const outClear = transformPixels(new Uint8ClampedArray(sky), tone(dClear), 1, 1, 0);
    expect(outClear[2]).toBeGreaterThan(outClear[0]);

    const dSilver = createDocument(100, 100);
    dSilver.filter = 'silver';
    const outSilver = transformPixels(new Uint8ClampedArray(sky), tone(dSilver), 1, 1, 0);
    // Monochrome output should have equal R/G/B channels
    expect(outSilver[0]).toBe(outSilver[1]);
    expect(outSilver[1]).toBe(outSilver[2]);
  });

  it('darkens image corners more than center when vignette is positive', () => {
    const d = createDocument(10, 10);
    d.adjustments.vignette = 80;
    // 3x3 uniform mid-gray image
    const pixels = new Uint8ClampedArray(3 * 3 * 4);
    for (let i = 0; i < pixels.length; i += 4) {
      pixels[i] = 160;
      pixels[i + 1] = 160;
      pixels[i + 2] = 160;
      pixels[i + 3] = 255;
    }
    const out = transformPixels(pixels, tone(d), 3, 3, 0);
    const corner = out[0];
    const center = out[(1 * 3 + 1) * 4];
    expect(center).toBeGreaterThan(corner);
  });
});

describe('RAW format validation and decoding helpers', () => {
  it('recognizes major camera RAW headers and rejects spoofed extensions', async () => {
    const { hasRawHeader, isRawFilename } = await import('../src/features/photos/validate-photo');
    expect(isRawFilename('DSC01234.ARW')).toBe(true);
    expect(isRawFilename('IMG_0001.cr3')).toBe(true);
    expect(isRawFilename('DSCF0001.RAF')).toBe(true);
    expect(isRawFilename('photo.jpg')).toBe(false);

    // TIFF little-endian (ARW/DNG/NEF/CR2)
    expect(hasRawHeader(new Uint8Array([0x49, 0x49, 0x2a, 0x00, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe(
      true,
    );
    // Canon CR3 (ftypcrx)
    const cr3 = new Uint8Array(16);
    cr3.set([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x63, 0x72, 0x78, 0x20]);
    expect(hasRawHeader(cr3)).toBe(true);
    // Fujifilm RAF
    const raf = new Uint8Array(16);
    'FUJIFILMCCD-RAW'.split('').forEach((ch, i) => (raf[i] = ch.charCodeAt(0)));
    expect(hasRawHeader(raf)).toBe(true);
    // Plain text spoofed as .arw
    expect(hasRawHeader(new Uint8Array([0x68, 0x65, 0x6c, 0x6c, 0x6f, 0, 0, 0, 0, 0, 0, 0]))).toBe(
      false,
    );
  });

  it('maps LibRaw metadata and converts 3-channel RGB pixels to RGBA', async () => {
    const { mapRawMetadata, rawPixelsToRgba } = await import('../src/features/photos/raw-decoder');
    const meta = mapRawMetadata({
      camera_make: 'FUJIFILM',
      camera_model: 'X-T5',
      focal_len: 35,
      aperture: 1.4,
      shutter: 1 / 500,
      iso_speed: 160,
      timestamp: new Date(2026, 4, 10, 9, 5, 3),
      lens: { Lens: 'XF35mmF1.4 R' } as any,
    } as any);
    expect(meta).toEqual({
      make: 'FUJIFILM',
      model: 'X-T5',
      lens: 'XF35mmF1.4 R',
      focal: '35',
      aperture: '1.4',
      shutter: '1/500',
      iso: '160',
      date: '2026:05:10 09:05:03',
    });

    const rgba = rawPixelsToRgba({
      width: 2,
      height: 1,
      colors: 3,
      bits: 8,
      dataSize: 6,
      data: new Uint8Array([10, 20, 30, 200, 150, 100]),
    });
    expect([...rgba]).toEqual([10, 20, 30, 255, 200, 150, 100, 255]);
  });
});
