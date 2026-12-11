export type FilterCategory = 'all' | 'japanese' | 'landscape' | 'film' | 'monochrome';

export const filterCategories: { id: FilterCategory; name: string }[] = [
  { id: 'all', name: '全部' },
  { id: 'japanese', name: '日系' },
  { id: 'landscape', name: '风景' },
  { id: 'film', name: '胶片' },
  { id: 'monochrome', name: '黑白' },
];

export type BaseAdjustments = {
  exposure: number;
  contrast: number;
  highlights: number;
  shadows: number;
  temperature: number;
  tint: number;
  vibrance: number;
  saturation: number;
  fade: number;
  grain: number;
  vignette: number;
};

/**
 * 8-band HSL deltas indexed as:
 * 0: Red (0°), 1: Orange/Skin (30°), 2: Yellow (60°), 3: Green (120°),
 * 4: Cyan/Aqua (180°), 5: Blue (220°), 6: Purple (275°), 7: Magenta (320°)
 */
export type HslBand = [hueDeg: number, satDelta: number, lumDelta: number];
export type Hsl8 = [HslBand, HslBand, HslBand, HslBand, HslBand, HslBand, HslBand, HslBand];

export type RGB3 = [number, number, number];

export type ColorGrade = BaseAdjustments & {
  sCurve: number; // -100..100 filmic S-curve
  whites: number; // -100..100 highlight roll-off / white point
  blacks: number; // -100..100 black point
  shadowTint: RGB3; // -1..1 split toning shadows
  highlightTint: RGB3; // -1..1 split toning highlights
  splitBalance: number; // -1..1 midpoint bias
  hsl: Hsl8; // 8-band selective color
  bwMix: number; // 0..1 monochrome blend
  bwWeights: RGB3; // monochrome channel mixer weights
};

export type FilterPreset = {
  id: string;
  name: string;
  subtitle: string;
  category: Exclude<FilterCategory, 'all'> | 'none';
  tone: Partial<BaseAdjustments>;
  recipe?: Partial<Omit<ColorGrade, keyof BaseAdjustments>>;
};

export const zeroHsl: Hsl8 = [
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
];

export const neutralAdjustments: BaseAdjustments = {
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  temperature: 0,
  tint: 0,
  vibrance: 0,
  saturation: 0,
  fade: 0,
  grain: 0,
  vignette: 0,
};

export const neutralGrade: ColorGrade = {
  ...neutralAdjustments,
  sCurve: 0,
  whites: 0,
  blacks: 0,
  shadowTint: [0, 0, 0],
  highlightTint: [0, 0, 0],
  splitBalance: 0,
  hsl: zeroHsl,
  bwMix: 0,
  bwWeights: [0.299, 0.587, 0.114],
};

function hsl(overrides: Partial<Record<0 | 1 | 2 | 3 | 4 | 5 | 6 | 7, HslBand>>): Hsl8 {
  return [
    overrides[0] ?? [0, 0, 0],
    overrides[1] ?? [0, 0, 0],
    overrides[2] ?? [0, 0, 0],
    overrides[3] ?? [0, 0, 0],
    overrides[4] ?? [0, 0, 0],
    overrides[5] ?? [0, 0, 0],
    overrides[6] ?? [0, 0, 0],
    overrides[7] ?? [0, 0, 0],
  ];
}

export const filterPresets: FilterPreset[] = [
  {
    id: 'original',
    name: '原图',
    subtitle: '保留原始影调与色彩',
    category: 'none',
    tone: {},
  },

  // ── 日系 Japanese ──────────────────────────────────────────────────────────
  {
    id: 'jp-air',
    name: '空气日系',
    subtitle: '通透高明度 · 青蓝暗部 · 柔和肤色',
    category: 'japanese',
    tone: {
      exposure: 0.22,
      contrast: -16,
      highlights: -26,
      shadows: 24,
      temperature: -12,
      tint: 6,
      vibrance: 10,
      saturation: -12,
      fade: 14,
      grain: 6,
    },
    recipe: {
      sCurve: -8,
      whites: 8,
      blacks: 12,
      shadowTint: [-0.07, 0.03, 0.12],
      highlightTint: [0.05, 0.03, -0.02],
      splitBalance: 0.1,
      hsl: hsl({
        1: [3, -0.06, 0.09], // 橙色/肤色微暖提亮
        2: [8, -0.18, 0.06], // 黄色收敛
        3: [18, -0.26, 0.05], // 绿色偏青、降饱和
        4: [-4, 0.12, 0.06], // 青色清透
        5: [-14, 0.08, 0.12], // 蓝色偏青且提亮（日系天空）
      }),
    },
  },
  {
    id: 'jp-chrome',
    name: '富士清透',
    subtitle: '经典负片质感 · 低饱和青绿 · 克制反差',
    category: 'japanese',
    tone: {
      exposure: 0.05,
      contrast: 10,
      highlights: -18,
      shadows: -8,
      temperature: -6,
      tint: -4,
      vibrance: -6,
      saturation: -16,
      fade: 8,
      grain: 10,
    },
    recipe: {
      sCurve: 20,
      whites: -6,
      blacks: -6,
      shadowTint: [-0.05, 0.04, 0.07],
      highlightTint: [0.06, 0.03, -0.04],
      splitBalance: -0.05,
      hsl: hsl({
        0: [4, -0.08, -0.04], // 红偏砖红
        1: [2, -0.1, 0.04], // 肤色克制干净
        2: [-6, -0.16, 0.0],
        3: [16, -0.28, -0.12], // 绿压暗偏青（Classic Chrome 标志）
        4: [-6, 0.06, -0.06],
        5: [-12, -0.08, -0.08], // 天空偏青灰蓝
      }),
    },
  },
  {
    id: 'jp-summer',
    name: '夏日胶片',
    subtitle: '晴空海风 · 暖米高光 · 青绿暗部',
    category: 'japanese',
    tone: {
      exposure: 0.14,
      contrast: -6,
      highlights: -20,
      shadows: 18,
      temperature: 6,
      tint: -8,
      vibrance: 16,
      saturation: -6,
      fade: 12,
      grain: 12,
    },
    recipe: {
      sCurve: 10,
      whites: 6,
      shadowTint: [-0.06, 0.06, 0.09],
      highlightTint: [0.09, 0.06, -0.05],
      splitBalance: 0.05,
      hsl: hsl({
        1: [2, -0.04, 0.07],
        2: [6, -0.12, 0.05],
        3: [14, -0.14, 0.02],
        4: [0, 0.18, 0.05],
        5: [-16, 0.16, 0.04], // 夏日晴空青蓝
      }),
    },
  },
  {
    id: 'jp-kyoto',
    name: '京都阴雨',
    subtitle: '静谧湿润 · 冷调青墨 · 柔和暗部',
    category: 'japanese',
    tone: {
      exposure: -0.06,
      contrast: -8,
      highlights: -18,
      shadows: 14,
      temperature: -18,
      tint: -10,
      vibrance: 4,
      saturation: -22,
      fade: 10,
      grain: 8,
    },
    recipe: {
      sCurve: 12,
      shadowTint: [-0.08, 0.03, 0.1],
      highlightTint: [-0.02, 0.03, 0.04],
      splitBalance: 0,
      hsl: hsl({
        0: [-4, -0.16, -0.04],
        1: [0, -0.18, 0.02],
        2: [-8, -0.24, -0.04],
        3: [20, -0.22, -0.1],
        4: [4, 0.1, -0.04],
        5: [-8, 0.06, -0.06],
      }),
    },
  },
  {
    id: 'mist',
    name: '雾色',
    subtitle: '低反差柔雾 · 清冷空气感',
    category: 'japanese',
    tone: {
      contrast: -14,
      highlights: -25,
      shadows: 16,
      temperature: -10,
      tint: 4,
      saturation: -18,
      fade: 16,
    },
    recipe: {
      shadowTint: [-0.04, 0.02, 0.08],
      highlightTint: [0.02, 0.02, 0.03],
    },
  },
  {
    id: 'soft',
    name: '柔光',
    subtitle: '奶油高光 · 轻盈明亮',
    category: 'japanese',
    tone: {
      exposure: 0.18,
      contrast: -20,
      highlights: -30,
      shadows: 22,
      temperature: 6,
      tint: 6,
      saturation: -8,
      fade: 12,
    },
    recipe: {
      whites: -10,
      highlightTint: [0.07, 0.04, 0.0],
      shadowTint: [-0.02, 0.01, 0.05],
      hsl: hsl({
        1: [2, -0.06, 0.08],
      }),
    },
  },

  // ── 风景 Landscape ─────────────────────────────────────────────────────────
  {
    id: 'ls-clear',
    name: '晴空通透',
    subtitle: '蓝天压暗提纯 · 通透风光 · 自然饱和',
    category: 'landscape',
    tone: {
      exposure: 0.04,
      contrast: 12,
      highlights: -22,
      shadows: 14,
      temperature: -4,
      vibrance: 26,
      saturation: 4,
      vignette: 14,
    },
    recipe: {
      sCurve: 22,
      whites: 10,
      blacks: -8,
      shadowTint: [-0.03, 0.01, 0.05],
      highlightTint: [0.03, 0.02, -0.01],
      hsl: hsl({
        2: [-4, 0.1, 0.04],
        3: [6, 0.08, -0.04],
        4: [-4, 0.14, -0.06],
        5: [-4, 0.22, -0.16], // 蓝天压暗提饱和，层次更深邃
      }),
    },
  },
  {
    id: 'ls-sunset',
    name: '日落熔金',
    subtitle: '黄金时刻 · 暖金高光 · 冷暖撞色',
    category: 'landscape',
    tone: {
      exposure: 0.06,
      contrast: 10,
      highlights: -24,
      shadows: 10,
      temperature: 22,
      tint: 10,
      vibrance: 22,
      saturation: 6,
      vignette: 18,
    },
    recipe: {
      sCurve: 18,
      whites: 6,
      shadowTint: [-0.08, -0.01, 0.11], // 阴影冷蓝，与金色天空呼应
      highlightTint: [0.14, 0.06, -0.09],
      splitBalance: 0.1,
      hsl: hsl({
        0: [6, 0.16, -0.02],
        1: [-4, 0.24, 0.04], // 落日橙金强化
        2: [-12, 0.2, 0.02], // 黄色向金橙偏移
        5: [-6, 0.08, -0.14], // 天空暗部蓝压深
      }),
    },
  },
  {
    id: 'ls-forest',
    name: '森系秘境',
    subtitle: '墨绿青苔 · 深邃林影 · 柔和光泽',
    category: 'landscape',
    tone: {
      exposure: -0.04,
      contrast: 14,
      highlights: -20,
      shadows: -6,
      temperature: -10,
      tint: -8,
      vibrance: 10,
      saturation: -10,
      vignette: 22,
    },
    recipe: {
      sCurve: 20,
      blacks: -8,
      shadowTint: [-0.06, 0.05, 0.06],
      highlightTint: [0.05, 0.04, -0.04],
      hsl: hsl({
        1: [-4, 0.08, 0.04], // 树干/土地保留暖棕
        2: [14, -0.2, -0.08], // 刺眼黄绿转向沉稳绿
        3: [18, -0.14, -0.16], // 绿色偏墨青且压暗
        4: [4, 0.08, -0.08],
        5: [-10, -0.1, -0.1],
      }),
    },
  },
  {
    id: 'ls-alpine',
    name: '雪山冷峻',
    subtitle: '高反差清冽 · 冰川蓝青 · 建筑风光',
    category: 'landscape',
    tone: {
      exposure: 0.06,
      contrast: 18,
      highlights: -14,
      shadows: -6,
      temperature: -18,
      tint: 2,
      vibrance: 14,
      saturation: -8,
      vignette: 12,
    },
    recipe: {
      sCurve: 26,
      whites: 12,
      blacks: -12,
      shadowTint: [-0.06, 0.0, 0.1],
      highlightTint: [-0.02, 0.01, 0.05],
      hsl: hsl({
        2: [0, -0.18, 0.0],
        3: [12, -0.2, -0.06],
        4: [0, 0.16, 0.02],
        5: [-4, 0.18, -0.1],
      }),
    },
  },
  {
    id: 'forest',
    name: '山野',
    subtitle: '冷峻山林 · 克制自然色调',
    category: 'landscape',
    tone: {
      temperature: -14,
      tint: -4,
      saturation: -12,
      contrast: 12,
      vignette: 12,
    },
    recipe: {
      sCurve: 14,
      shadowTint: [-0.04, 0.03, 0.05],
      hsl: hsl({
        2: [10, -0.14, -0.04],
        3: [12, -0.12, -0.1],
      }),
    },
  },

  // ── 胶片 Film ──────────────────────────────────────────────────────────────
  {
    id: 'film-kodak',
    name: '柯达暖调',
    subtitle: 'Portra 暖金 · 柔和暗部 · 胶片颗粒',
    category: 'film',
    tone: {
      exposure: 0.1,
      contrast: -4,
      highlights: -18,
      shadows: 16,
      temperature: 16,
      tint: 6,
      vibrance: 12,
      saturation: -6,
      fade: 12,
      grain: 16,
    },
    recipe: {
      sCurve: 12,
      shadowTint: [-0.02, 0.02, 0.04],
      highlightTint: [0.11, 0.07, -0.06],
      splitBalance: 0.05,
      hsl: hsl({
        0: [6, 0.06, 0.02],
        1: [2, 0.08, 0.06], // 暖润肤色
        2: [-6, 0.06, 0.04],
        3: [10, -0.2, -0.04],
        5: [-10, -0.08, 0.04],
      }),
    },
  },
  {
    id: 'cinematic',
    name: '青橙电影',
    subtitle: 'Teal & Orange · 暗部青蓝 · 高光暖橙',
    category: 'film',
    tone: {
      contrast: 18,
      highlights: -20,
      shadows: -10,
      temperature: 4,
      vibrance: 10,
      saturation: -14,
      fade: 8,
      grain: 10,
      vignette: 24,
    },
    recipe: {
      sCurve: 26,
      shadowTint: [-0.11, 0.04, 0.12],
      highlightTint: [0.13, 0.05, -0.09],
      splitBalance: -0.05,
      hsl: hsl({
        0: [8, 0.08, 0.0],
        1: [-4, 0.14, 0.04],
        2: [-14, -0.12, 0.0],
        3: [22, -0.26, -0.08],
        4: [-6, 0.14, -0.04],
        5: [-14, 0.12, -0.1],
      }),
    },
  },
  {
    id: 'warm',
    name: '暖日',
    subtitle: '午后阳光 · 温暖明朗',
    category: 'film',
    tone: {
      exposure: 0.12,
      temperature: 24,
      tint: 4,
      vibrance: 10,
      saturation: 4,
      fade: 6,
    },
    recipe: {
      highlightTint: [0.09, 0.05, -0.05],
      hsl: hsl({
        1: [0, 0.08, 0.04],
        2: [-6, 0.08, 0.02],
      }),
    },
  },
  {
    id: 'nostalgia',
    name: '旧时',
    subtitle: '复古相纸 · 明显褪色 · 暖棕颗粒',
    category: 'film',
    tone: {
      contrast: -14,
      temperature: 20,
      tint: 6,
      saturation: -26,
      shadows: 14,
      fade: 24,
      grain: 20,
      vignette: 16,
    },
    recipe: {
      shadowTint: [0.04, 0.01, -0.04],
      highlightTint: [0.1, 0.06, -0.07],
    },
  },

  // ── 黑白 Monochrome ────────────────────────────────────────────────────────
  {
    id: 'silver',
    name: '银盐高反差',
    subtitle: '压暗蓝天 · 硬朗明暗 · 胶片颗粒',
    category: 'monochrome',
    tone: {
      contrast: 22,
      highlights: -10,
      shadows: -8,
      grain: 16,
      vignette: 16,
    },
    recipe: {
      sCurve: 28,
      whites: 10,
      blacks: -12,
      bwMix: 1,
      bwWeights: [0.42, 0.46, 0.12], // 红黄滤镜感：压暗蓝天、提亮肤色与暖景
    },
  },
  {
    id: 'bw-doc',
    name: '纪实黑白',
    subtitle: '柔和灰阶 · 暗部微抬 · 细腻纪实',
    category: 'monochrome',
    tone: {
      exposure: 0.06,
      contrast: 4,
      highlights: -16,
      shadows: 16,
      fade: 14,
      grain: 12,
    },
    recipe: {
      sCurve: 10,
      bwMix: 1,
      bwWeights: [0.3, 0.56, 0.14],
    },
  },
];

export function resolveGrade(
  adjustments: Partial<BaseAdjustments>,
  filterId: string,
  strength: number,
): ColorGrade {
  const k = Math.max(0, Math.min(100, strength)) / 100;
  const preset = filterPresets.find((f) => f.id === filterId);
  const t = preset?.tone ?? {};
  const r = preset?.recipe ?? {};

  const add = (key: keyof BaseAdjustments) => (adjustments[key] ?? 0) + (t[key] ?? 0) * k;

  const scale3 = (v?: RGB3): RGB3 => (v ? [v[0] * k, v[1] * k, v[2] * k] : [0, 0, 0]);

  const hslResult = zeroHsl.map((_, i) => {
    const band = r.hsl?.[i];
    return band ? ([band[0] * k, band[1] * k, band[2] * k] as HslBand) : ([0, 0, 0] as HslBand);
  }) as Hsl8;

  return {
    exposure: add('exposure'),
    contrast: add('contrast'),
    highlights: add('highlights'),
    shadows: add('shadows'),
    temperature: add('temperature'),
    tint: add('tint'),
    vibrance: add('vibrance'),
    saturation: add('saturation'),
    fade: Math.max(0, Math.min(100, add('fade'))),
    grain: Math.max(0, Math.min(100, add('grain'))),
    vignette: Math.max(-100, Math.min(100, add('vignette'))),
    sCurve: (r.sCurve ?? 0) * k,
    whites: (r.whites ?? 0) * k,
    blacks: (r.blacks ?? 0) * k,
    shadowTint: scale3(r.shadowTint),
    highlightTint: scale3(r.highlightTint),
    splitBalance: (r.splitBalance ?? 0) * k,
    hsl: hslResult,
    bwMix: Math.max(0, Math.min(1, (r.bwMix ?? 0) * k)),
    bwWeights: r.bwWeights ?? [0.299, 0.587, 0.114],
  };
}

export function isNeutralGrade(g: ColorGrade): boolean {
  return (
    g.exposure === 0 &&
    g.contrast === 0 &&
    g.highlights === 0 &&
    g.shadows === 0 &&
    g.temperature === 0 &&
    g.tint === 0 &&
    g.vibrance === 0 &&
    g.saturation === 0 &&
    g.fade === 0 &&
    g.grain === 0 &&
    g.vignette === 0 &&
    g.sCurve === 0 &&
    g.whites === 0 &&
    g.blacks === 0 &&
    g.bwMix === 0 &&
    g.shadowTint[0] === 0 &&
    g.shadowTint[1] === 0 &&
    g.shadowTint[2] === 0 &&
    g.highlightTint[0] === 0 &&
    g.highlightTint[1] === 0 &&
    g.highlightTint[2] === 0 &&
    g.hsl.every(([h, s, l]) => h === 0 && s === 0 && l === 0)
  );
}
