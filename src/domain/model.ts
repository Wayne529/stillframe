import { z } from 'zod';
import { matchBrand } from './brands';
import {
  filterPresets,
  filterCategories,
  neutralAdjustments,
  resolveGrade,
  isNeutralGrade,
  type ColorGrade,
  type FilterCategory,
  type FilterPreset,
} from './filters';
export { filterCategories, isNeutralGrade, type ColorGrade, type FilterCategory, type FilterPreset };
export const metadataKeys = ['focal', 'aperture', 'shutter', 'iso', 'lens', 'date'] as const;
export type MetadataKey = (typeof metadataKeys)[number];
export const defaultMetadataFields: MetadataKey[] = ['focal', 'aperture', 'shutter', 'iso'];
export const nodeSchema = z.object({
  id: z.string(),
  kind: z.enum(['photo', 'text', 'image', 'rect']),
  name: z.string(),
  x: z.number().finite(),
  y: z.number().finite(),
  width: z.number().positive(),
  height: z.number().positive(),
  rotation: z.number().finite(),
  opacity: z.number().min(0).max(1),
  visible: z.boolean(),
  locked: z.boolean(),
  keepRatio: z.boolean(),
  fill: z.string(),
  text: z.string(),
  binding: z.string(),
  fontSize: z.number().positive(),
  fontFamily: z.string(),
  bold: z.boolean().default(false),
  italic: z.boolean().default(false),
  underline: z.boolean().default(false),
  textBoxMode: z.enum(['auto', 'fixed']).default('auto'),
  align: z.enum(['left', 'center', 'right']),
  assetId: z.string(),
  radius: z.number().nonnegative(),
  anchor: z.enum(['photo', 'footer', 'canvas']),
});
export type SceneNode = z.infer<typeof nodeSchema>;
export const adjustmentSchema = z.object({
  exposure: z.number().min(-2).max(2),
  contrast: z.number().min(-100).max(100),
  highlights: z.number().min(-100).max(100),
  shadows: z.number().min(-100).max(100),
  temperature: z.number().min(-100).max(100),
  tint: z.number().min(-100).max(100).default(0),
  vibrance: z.number().min(-100).max(100).default(0),
  saturation: z.number().min(-100).max(100),
  fade: z.number().min(0).max(100).default(0),
  grain: z.number().min(0).max(100).default(0),
  vignette: z.number().min(-100).max(100).default(0),
});
export type Adjustments = z.infer<typeof adjustmentSchema>;
export const documentSchema = z.object({
  version: z.literal(1),
  template: z.string(),
  width: z.number().positive().max(20000),
  height: z.number().positive().max(20000),
  photoHeight: z.number().positive(),
  nodes: z.array(nodeSchema).max(100),
  adjustments: adjustmentSchema,
  filter: z.string(),
  strength: z.number().min(0).max(100),
  metadataFields: z.array(z.enum(metadataKeys)).default([...defaultMetadataFields]),
});
export type SceneDocument = z.infer<typeof documentSchema>;
export type Metadata = {
  make: string;
  model: string;
  lens: string;
  focal: string;
  aperture: string;
  shutter: string;
  iso: string;
  date: string;
};
export type Photo = {
  id: string;
  file: File;
  url: string;
  width: number;
  height: number;
  metadata: Metadata;
  originalMetadata: Metadata;
  document: SceneDocument;
  fingerprint: string;
};
export type ExportSettings = {
  format: 'image/jpeg' | 'image/png' | 'image/webp';
  quality: number;
  longEdge: number;
  keepExif: boolean;
};
export const neutral: Adjustments = { ...neutralAdjustments };
export const templates = [
  { id: 'classic', name: '经典 · 参数铭牌', description: '拍摄信息与个人落款，清晰有序' },
  { id: 'gallery', name: '留白 · 画廊装裱', description: '让影像拥有恰好的呼吸感' },
  { id: 'blur', name: '氛围 · 柔光悬浮', description: '从照片延伸的色彩与光' },
  { id: 'cinema', name: '电影 · 宽幅叙事', description: '把这一刻，留在电影里' },
  { id: 'polaroid', name: '相纸 · 拍立得手记', description: '给日常一点手写的温度' },
  { id: 'overlay', name: '轻量 · 透明内嵌', description: '轻轻落款，不打扰画面' },
  { id: 'film', name: '胶片 · 底片编号', description: '黑色底片、齿孔与帧号' },
  { id: 'magazine', name: '杂志 · 封面人物', description: '大刊名、期号与封面标题' },
  { id: 'postcard', name: '旅行 · 邮戳明信片', description: '记录旅途中的地点与日期' },
  { id: 'exhibit', name: '展览 · 侧栏作品卡', description: '在照片右侧排入作品信息' },
  { id: 'archive', name: '档案 · 标本记录', description: '用编号、地点与日期整理影像' },
  { id: 'newspaper', name: '报纸 · 摄影报道', description: '报头、分隔线与一行图注' },
  { id: 'darkroom', name: '暗房 · 银盐印相', description: '深色卡纸、浅色内框与签名' },
  { id: 'record', name: '唱片 · 方形封套', description: '方形版面搭配色块和标题' },
];
export const filters = filterPresets;
export function tone(d: SceneDocument): ColorGrade {
  return resolveGrade(d.adjustments, d.filter, d.strength);
}
const base = (
  id: string,
  kind: SceneNode['kind'],
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
): SceneNode => ({
  id,
  kind,
  name,
  x,
  y,
  width,
  height,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
  keepRatio: kind === 'photo' || kind === 'image',
  fill: '#252a2b',
  text: '',
  binding: '',
  fontSize: 16,
  fontFamily: 'Stillframe Sans',
  bold: false,
  italic: false,
  underline: false,
  textBoxMode: 'auto',
  align: 'left',
  assetId: '',
  radius: 0,
  anchor: 'canvas',
});
export const makeNode = base;
function createEditorialDocument(
  w: number,
  h: number,
  template: string,
): SceneDocument | undefined {
  const layouts: Record<string, [number, number, number, number, string, string]> = {
    film: [66, 38, 868, 52, '#171617', '#efbd79'],
    magazine: [36, 125, 928, 104, '#f0e7dc', '#722238'],
    postcard: [32, 32, 936, 132, '#fcf4de', '#994637'],
    exhibit: [32, 32, 690, 32, '#eeede7', '#28302d'],
    archive: [42, 48, 916, 124, '#e7dec8', '#544937'],
    newspaper: [34, 110, 932, 78, '#f3efe4', '#242424'],
    darkroom: [92, 74, 816, 112, '#262728', '#e8e1d5'],
    record: [42, 40, 916, 0, '#20423d', '#fff0c9'],
  };
  const layout = Object.hasOwn(layouts, template) ? layouts[template] : undefined;
  if (!layout) return;
  const [x, y, width, footer, paperColor, ink] = layout;
  const photoHeight = template === 'record' ? 730 : (width * h) / w;
  const height =
    template === 'record'
      ? 1000
      : template === 'exhibit'
        ? Math.max(192, y + photoHeight + footer)
        : y + photoHeight + footer;
  const nodes: SceneNode[] = [];
  const rect = (
    id: string,
    x: number,
    y: number,
    width: number,
    height: number,
    fill: string,
    below = false,
    radius = 0,
  ) => {
    nodes.push({
      ...base(id, 'rect', id === 'paper' ? '相纸背景' : '装饰', x, y, width, height),
      fill,
      radius,
      locked: true,
      anchor: below ? 'footer' : 'canvas',
    });
  };
  const label = (
    id: string,
    name: string,
    text: string,
    x: number,
    y: number,
    width: number,
    fontSize: number,
    below = false,
    binding = '',
    align: SceneNode['align'] = 'left',
  ) => {
    nodes.push({
      ...base(id, 'text', name, x, y, width, fontSize * 1.5),
      text,
      binding,
      fontSize,
      align,
      fill: ink,
      textBoxMode: 'fixed',
      fontFamily: fontSize >= 32 ? 'Stillframe Serif' : 'Stillframe Sans',
      anchor: below ? 'footer' : 'canvas',
    });
  };
  rect('paper', 0, 0, 1000, height, paperColor);
  if (template === 'darkroom') {
    rect('template-mat', x - 8, y - 8, width + 16, photoHeight + 16, '#dfd9ce');
  }
  nodes.push({ ...base('photo', 'photo', '照片', x, y, width, photoHeight), anchor: 'photo' });
  const bottom = y + photoHeight;
  switch (template) {
    case 'film':
      for (const side of [19, 954]) {
        for (const [index, offset] of [6, 24, 42].entries()) {
          rect(`template-perf-${side}-${index}`, side, offset, 26, 11, '#e8ddcc', false, 3);
        }
      }
      label('template-frame', '帧号', '35 MM   /   FRAME 01', x, bottom + 15, 370, 18, true);
      break;
    case 'magazine':
      label('template-masthead', '刊名', 'PORTRAIT', x, 10, 690, 76);
      label('template-issue', '期号', 'VOL. 01', 790, 49, 165, 23, false, '', 'right');
      label('template-headline', '封面标题', '人物特写', x, bottom + 14, 600, 43, true);
      break;
    case 'postcard':
      label('template-place', '地点', '来自这里的明信片', x, bottom + 19, 665, 40, true);
      label('template-date', '拍摄日期', '', x, bottom + 76, 550, 18, true, 'date');
      rect('template-stamp', 855, bottom + 13, 92, 92, '#eed9bc', true, 46);
      label(
        'template-stamp-text',
        '邮戳',
        'AIR MAIL',
        855,
        bottom + 47,
        92,
        15,
        true,
        '',
        'center',
      );
      break;
    case 'exhibit':
      label('template-index', '展览编号', 'EXHIBITION  /  01', 752, 32, 216, 15);
      label('template-title', '作品名', '未命名作品', 752, 62, 216, 30);
      label('template-date', '拍摄日期', '', 752, 112, 216, 15, false, 'date');
      break;
    case 'archive':
      rect('template-rule', x, bottom + 20, width, 2, ink, true);
      label('template-index', '标本编号', '标本  /  No. 001', x, bottom + 32, 275, 26, true);
      label('template-place', '采集地点', '采集地点', 350, bottom + 32, 270, 24, true);
      label('template-date', '拍摄日期', '', 668, bottom + 37, 290, 18, true, 'date');
      break;
    case 'newspaper':
      label('template-masthead', '报头', '影像纪事', x, 4, 650, 62);
      label('template-edition', '版次', 'PHOTO EDITION', 730, 40, 236, 17, false, '', 'right');
      rect('template-rule', x, 92, width, 3, ink);
      label('template-caption', '图注', '现场纪实', x, bottom + 16, 620, 24, true);
      break;
    case 'record':
      rect('template-band', 0, 784, 1000, 216, '#18342f');
      label('template-title', '封套标题', 'SIDE A', x, 796, 700, 82);
      label('template-catalog', '唱片编号', 'STILLFRAME RECORDS   /   001', x, 923, 640, 19);
      break;
  }
  label(
    'signature',
    '个人签名',
    '',
    template === 'exhibit' ? 752 : 720,
    template === 'exhibit'
      ? 140
      : template === 'record'
        ? 920
        : bottom + (template === 'film' ? 12 : 48),
    template === 'exhibit' ? 216 : template === 'postcard' ? 125 : 235,
    20,
    template !== 'exhibit' && template !== 'record',
    '',
    template === 'exhibit' ? 'left' : 'right',
  );
  return {
    version: 1,
    template,
    width: 1000,
    height,
    photoHeight,
    nodes,
    adjustments: { ...neutral },
    filter: 'original',
    strength: 100,
    metadataFields: [...defaultMetadataFields],
  };
}

export function createDocument(w: number, h: number, template = 'classic'): SceneDocument {
  const editorial = createEditorialDocument(w, h, template);
  if (editorial) return editorial;
  const gallery = template === 'gallery',
    polar = template === 'polaroid',
    overlay = template === 'overlay',
    cinema = template === 'cinema';
  const margin = overlay ? 0 : gallery ? 95 : polar ? 70 : 28;
  const pw = 1000 - margin * 2,
    ph = (pw * h) / w;
  const footer = overlay ? 0 : polar ? 180 : gallery ? 120 : 124;
  const top = cinema ? 90 : margin;
  const height = ph + top + footer + (cinema ? 60 : 0);
  const paper = {
    ...base('paper', 'rect', '相纸背景', 0, 0, 1000, height),
    fill: cinema ? '#161a1d' : '#f8f7f2',
    locked: true,
  };
  const photo = {
    ...base('photo', 'photo', '照片', margin, top, pw, ph),
    anchor: 'photo' as const,
    radius: template === 'blur' ? 6 : 0,
  };
  const color = overlay || cinema ? '#f8f7f2' : '#252a2b';
  const brand = {
    ...base('brand', 'text', '相机品牌', margin + 8, top + ph + (overlay ? -70 : 28), 270, 32),
    fill: color,
    fontSize: 24,
    binding: 'camera',
    anchor: 'footer' as const,
  };
  const params = {
    ...base(
      'parameters',
      'text',
      '拍摄参数',
      overlay ? 350 : 330,
      top + ph + (overlay ? -60 : 32),
      570,
      56,
    ),
    fill: color,
    fontSize: 16,
    binding: 'parameters',
    anchor: 'footer' as const,
  };
  const signature: SceneNode = {
    ...base('signature', 'text', '个人签名', 760, top + ph + (overlay ? -50 : 76), 190, 36),
    fill: color,
    text: '',
    fontFamily: 'Stillframe Serif',
    fontSize: 24,
    align: 'right' as const,
    anchor: 'footer' as const,
  };
  if (gallery) {
    brand.visible = false;
    params.x = margin;
    params.width = pw;
    params.align = 'center';
    params.fontSize = 13;
    signature.x = margin;
    signature.width = pw;
    signature.align = 'center';
  }
  if (polar) {
    brand.visible = false;
    params.x = margin;
    params.width = pw;
    params.align = 'center';
    params.fontSize = 13;
    signature.x = margin;
    signature.width = pw;
    signature.align = 'center';
    signature.y = top + ph + 95;
    signature.fontSize = 32;
  }
  return {
    version: 1,
    template,
    width: 1000,
    height,
    photoHeight: ph,
    nodes: [paper, photo, brand, params, signature],
    adjustments: { ...neutral },
    filter: 'original',
    strength: 100,
    metadataFields: [...defaultMetadataFields],
  };
}
export function reflow(d: SceneDocument, w: number, h: number): SceneDocument {
  const copy = structuredClone(d),
    p = copy.nodes.find((n) => n.kind === 'photo');
  if (!p || d.template === 'record') return copy;
  const newH = (p.width * h) / w,
    delta = newH - p.height;
  p.height = newH;
  copy.photoHeight = newH;
  copy.height = d.template === 'exhibit' ? Math.max(192, p.y + newH + 32) : copy.height + delta;
  copy.nodes.forEach((n) => {
    if (n.id === 'paper') n.height = copy.height;
    else if (n.id === 'template-mat') n.height += delta;
    else if (n.anchor === 'footer') n.y += delta;
  });
  return copy;
}
export function textFor(
  n: Pick<SceneNode, 'binding' | 'text'>,
  m: Metadata,
  fields: readonly MetadataKey[] = defaultMetadataFields,
): string {
  if (n.binding === 'camera') {
    const make = matchBrand(m.make, m.model)?.make || m.make;
    return m.model && make && m.model.toLowerCase().startsWith(make.toLowerCase())
      ? m.model
      : [make, m.model].filter(Boolean).join(' ');
  }
  if (n.binding === 'parameters' || metadataKeys.includes(n.binding as MetadataKey)) {
    const values: Record<MetadataKey, string> = {
      focal: m.focal ? `${m.focal.replace(/\s*mm$/i, '')}mm` : '',
      aperture: m.aperture ? `ƒ/${m.aperture.replace(/^[fƒ]\s*\/?\s*/i, '')}` : '',
      shutter: m.shutter ? `${m.shutter.replace(/\s*s$/i, '')}s` : '',
      iso: m.iso ? `ISO ${m.iso.replace(/^ISO\s*/i, '')}` : '',
      lens: m.lens,
      date: m.date,
    };
    if (n.binding !== 'parameters') return values[n.binding as MetadataKey] || '';
    return fields
      .map((key) => values[key])
      .filter(Boolean)
      .join('    ');
  }
  if (n.binding === 'date') return m.date;
  return n.text;
}
export function fitImage(iw: number, ih: number, x: number, y: number, w: number, h: number) {
  const s = Math.min(w / iw, h / ih);
  return { x: x + (w - iw * s) / 2, y: y + (h - ih * s) / 2, width: iw * s, height: ih * s };
}

// Change the frame without discarding the photographer's color work or personal assets.
export function switchTemplate(
  current: SceneDocument,
  w: number,
  h: number,
  id: string,
): SceneDocument {
  const next = createDocument(w, h, id);
  next.adjustments = { ...current.adjustments };
  next.filter = current.filter;
  next.strength = current.strength;
  next.metadataFields = [...current.metadataFields];
  const signature = current.nodes.find((n) => n.id === 'signature');
  const target = next.nodes.find((n) => n.id === 'signature');
  if (signature && target)
    Object.assign(target, {
      text: signature.text,
      fontFamily: signature.fontFamily,
      fontSize: signature.fontSize,
      bold: signature.bold,
      italic: signature.italic,
      underline: signature.underline,
      visible: signature.visible,
      opacity: signature.opacity,
    });
  const builtins = new Set(['paper', 'photo', 'brand', 'parameters', 'signature']);
  const extras = structuredClone(
    current.nodes.filter((n) => !builtins.has(n.id) && !n.id.startsWith('template-')),
  );
  for (const n of extras) {
    if (n.anchor === 'footer') n.y += next.height - current.height;
    const scale = Math.min(1, next.width / n.width, next.height / n.height);
    n.width *= scale;
    n.height *= scale;
    n.x = Math.max(0, Math.min(n.x, next.width - n.width));
    n.y = Math.max(0, Math.min(n.y, next.height - n.height));
  }
  next.nodes.push(...extras);
  return next;
}
