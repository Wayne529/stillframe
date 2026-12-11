import { isNeutralGrade, type ColorGrade } from '../domain/filters';
import { transformPixels } from './pixels';

let renderer: any = null,
  pixi: typeof import('pixi.js') | null = null,
  unavailable = false;

const vertex = `in vec2 aPosition;
out vec2 vTextureCoord;
out vec2 vUv;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
void main() {
  vec2 p = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  p.x = p.x * (2.0 / uOutputTexture.x) - 1.0;
  p.y = p.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  gl_Position = vec4(p, 0.0, 1.0);
  vTextureCoord = aPosition * (uOutputFrame.zw * uInputSize.zw);
  vUv = aPosition;
}`;

const fragment = `in vec2 vTextureCoord;
in vec2 vUv;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uTone;       // exposure, contrast, highlights, shadows
uniform vec4 uColor;      // temperature, tint, vibrance, saturation
uniform vec4 uCurve;      // sCurve, whites, blacks, fade
uniform vec4 uFinish;     // grain, vignette, aspect, bwMix
uniform vec4 uShadowTint; // r, g, b, splitBalance
uniform vec4 uHighTint;   // r, g, b, hasHsl
uniform vec4 uBwWeights;  // r, g, b, unused
uniform vec4 uHslHue0;    // bands 0..3 hue deg
uniform vec4 uHslHue1;    // bands 4..7 hue deg
uniform vec4 uHslSat0;    // bands 0..3 sat
uniform vec4 uHslSat1;    // bands 4..7 sat
uniform vec4 uHslLum0;    // bands 0..3 lum
uniform vec4 uHslLum1;    // bands 4..7 lum

vec3 rgbToHsl(vec3 c) {
  float maxC = max(c.r, max(c.g, c.b));
  float minC = min(c.r, min(c.g, c.b));
  float l = (maxC + minC) * 0.5;
  float d = maxC - minC;
  if (d < 1e-5) return vec3(0.0, 0.0, l);
  float s = l > 0.5 ? d / (2.0 - maxC - minC) : d / (maxC + minC);
  float h = 0.0;
  if (maxC == c.r) h = (c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0);
  else if (maxC == c.g) h = (c.b - c.r) / d + 2.0;
  else h = (c.r - c.g) / d + 4.0;
  return vec3(h * 60.0, s, l);
}

float hueToRgb(float p, float q, float t) {
  if (t < 0.0) t += 1.0;
  if (t > 1.0) t -= 1.0;
  if (t < 1.0 / 6.0) return p + (q - p) * 6.0 * t;
  if (t < 0.5) return q;
  if (t < 2.0 / 3.0) return p + (q - p) * (2.0 / 3.0 - t) * 6.0;
  return p;
}

vec3 hslToRgb(vec3 hsl) {
  if (hsl.y <= 1e-5) return vec3(hsl.z);
  float h = mod(hsl.x, 360.0) / 360.0;
  float q = hsl.z < 0.5 ? hsl.z * (1.0 + hsl.y) : hsl.z + hsl.y - hsl.z * hsl.y;
  float p = 2.0 * hsl.z - q;
  return vec3(
    hueToRgb(p, q, h + 1.0 / 3.0),
    hueToRgb(p, q, h),
    hueToRgb(p, q, h - 1.0 / 3.0)
  );
}

vec3 sampleHslDelta(float h) {
  float c0 = 0.0, c1 = 30.0, c2 = 60.0, c3 = 120.0, c4 = 180.0, c5 = 220.0, c6 = 275.0, c7 = 320.0, c8 = 360.0;
  vec3 b0 = vec3(uHslHue0.x, uHslSat0.x, uHslLum0.x);
  vec3 b1 = vec3(uHslHue0.y, uHslSat0.y, uHslLum0.y);
  vec3 b2 = vec3(uHslHue0.z, uHslSat0.z, uHslLum0.z);
  vec3 b3 = vec3(uHslHue0.w, uHslSat0.w, uHslLum0.w);
  vec3 b4 = vec3(uHslHue1.x, uHslSat1.x, uHslLum1.x);
  vec3 b5 = vec3(uHslHue1.y, uHslSat1.y, uHslLum1.y);
  vec3 b6 = vec3(uHslHue1.z, uHslSat1.z, uHslLum1.z);
  vec3 b7 = vec3(uHslHue1.w, uHslSat1.w, uHslLum1.w);
  if (h < c1) return mix(b0, b1, smoothstep(c0, c1, h));
  if (h < c2) return mix(b1, b2, smoothstep(c1, c2, h));
  if (h < c3) return mix(b2, b3, smoothstep(c2, c3, h));
  if (h < c4) return mix(b3, b4, smoothstep(c3, c4, h));
  if (h < c5) return mix(b4, b5, smoothstep(c4, c5, h));
  if (h < c6) return mix(b5, b6, smoothstep(c5, c6, h));
  if (h < c7) return mix(b6, b7, smoothstep(c6, c7, h));
  return mix(b7, b0, smoothstep(c7, c8, h));
}

float hashNoise(vec2 p) {
  float n = fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
  return n * 2.0 - 1.0;
}

void main() {
  vec4 src = texture(uTexture, vTextureCoord);
  vec3 straight = src.a > 0.0 ? src.rgb / src.a : vec3(0.0);

  // 1. Linear exposure + shadows/highlights
  vec3 rgb = pow(max(straight, vec3(0.0)), vec3(2.2)) * exp2(uTone.x);
  float lLin = clamp(dot(rgb, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
  float shift = uTone.w * 0.22 * (1.0 - lLin) * (1.0 - lLin) + uTone.z * 0.22 * lLin * lLin;
  rgb = pow(max(vec3(0.0), rgb + shift), vec3(1.0 / 2.2));

  // 2. White balance (Temperature + Tint)
  rgb += vec3(0.08, 0.015, -0.08) * uColor.x + vec3(0.04, -0.06, 0.04) * uColor.y;

  // 3. Blacks & Whites
  if (uCurve.y != 0.0 || uCurve.z != 0.0) {
    float lWb = clamp(dot(rgb, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
    float invL = 1.0 - lWb;
    rgb += uCurve.z * 0.12 * invL * invL * invL + uCurve.y * 0.12 * lWb * lWb * lWb;
  }

  // 4. Contrast, Filmic S-Curve, Fade
  rgb = (rgb - 0.5) * (1.0 + uTone.y) + 0.5;
  rgb = clamp(rgb, 0.0, 1.0);
  if (uCurve.x != 0.0) {
    vec3 sc = rgb * rgb * (3.0 - 2.0 * rgb);
    rgb = mix(rgb, sc, uCurve.x * 0.55);
  }
  if (uCurve.w > 0.0) {
    float fd = uCurve.w * 0.14;
    rgb = rgb * (1.0 - fd) + fd;
  }

  // 5. 8-Band Selective HSL
  if (uHighTint.w > 0.5) {
    vec3 hsl = rgbToHsl(clamp(rgb, 0.0, 1.0));
    if (hsl.y > 0.002) {
      vec3 delta = sampleHslDelta(hsl.x);
      float nh = mod(hsl.x + delta.x + 360.0, 360.0);
      float ns = clamp(hsl.y * (1.0 + delta.y), 0.0, 1.0);
      float nl = clamp(hsl.z + delta.z * 0.25 * hsl.y * (1.0 - abs(2.0 * hsl.z - 1.0)), 0.0, 1.0);
      rgb = hslToRgb(vec3(nh, ns, nl));
    }
  }

  // 6. Vibrance & Global Saturation
  if (uColor.z != 0.0) {
    float maxC = max(rgb.r, max(rgb.g, rgb.b));
    float minC = min(rgb.r, min(rgb.g, rgb.b));
    float curSat = maxC - minC;
    float grey = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    rgb = mix(vec3(grey), rgb, 1.0 + uColor.z * (1.0 - curSat) * 0.85);
  }
  if (uColor.w != 0.0) {
    float grey = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    rgb = mix(vec3(grey), rgb, 1.0 + uColor.w);
  }

  // 7. Split Toning
  float lum = clamp(dot(rgb, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
  float bal = clamp(0.5 - uShadowTint.w * 0.3, 0.15, 0.85);
  float shW = clamp((bal - lum) / bal, 0.0, 1.0);
  float hiW = clamp((lum - bal) / (1.0 - bal), 0.0, 1.0);
  rgb += uShadowTint.rgb * (shW * shW * 0.45) + uHighTint.rgb * (hiW * hiW * 0.45);

  // 8. Monochrome Channel Mixer
  if (uFinish.w > 0.0) {
    float bw = dot(clamp(rgb, 0.0, 1.0), uBwWeights.rgb);
    rgb = mix(rgb, vec3(bw), uFinish.w);
  }

  // 9. Vignette & Film Grain
  if (uFinish.y != 0.0) {
    float dist = length((vUv - 0.5) * 1.414);
    float mask = smoothstep(0.35, 1.15, dist);
    if (uFinish.y > 0.0) {
      rgb *= 1.0 - uFinish.y * 0.58 * mask;
    } else {
      rgb = mix(rgb, vec3(1.0), -uFinish.y * 0.35 * mask);
    }
  }
  if (uFinish.x > 0.0) {
    float lumG = clamp(dot(rgb, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
    float midW = 1.0 - abs(2.0 * lumG - 1.0);
    float n = hashNoise(floor(vec2(vUv.x * 1200.0, vUv.y * 1200.0 * uFinish.z)));
    rgb += n * uFinish.x * 0.09 * (0.35 + 0.65 * midW);
  }

  finalColor = vec4(clamp(rgb, 0.0, 1.0) * src.a, src.a);
}`;

export async function filtered(
  source: ImageBitmap,
  g: ColorGrade,
): Promise<{ canvas: OffscreenCanvas; backend: string }> {
  const { width, height } = source;
  const out = new OffscreenCanvas(width, height),
    ctx = out.getContext('2d')!;
  if (isNeutralGrade(g)) {
    ctx.drawImage(source, 0, 0);
    return { canvas: out, backend: 'original' };
  }
  if (!unavailable)
    try {
      pixi ??= await import('pixi.js');
      if (!renderer) {
        pixi.DOMAdapter.set(pixi.WebWorkerAdapter);
        renderer = await pixi.autoDetectRenderer({
          canvas: new OffscreenCanvas(width, height),
          width,
          height,
          preference: 'webgl',
          antialias: false,
          backgroundAlpha: 0,
        });
      }
      const gl = renderer.gl;
      if (gl && Math.max(width, height) > gl.getParameter(gl.MAX_TEXTURE_SIZE))
        throw new Error('GPU_TEXTURE_LIMIT');
      renderer.resize(width, height);
      const texture = pixi.Texture.from(source),
        sprite = new pixi.Sprite(texture);
      const hasHsl = g.hsl.some(([h, s, l]) => h !== 0 || s !== 0 || l !== 0) ? 1 : 0;
      const filter = new pixi.Filter({
        glProgram: pixi.GlProgram.from({ vertex, fragment }),
        resources: {
          toneUniforms: {
            uTone: {
              value: [g.exposure, g.contrast / 100, g.highlights / 100, g.shadows / 100],
              type: 'vec4<f32>',
            },
            uColor: {
              value: [g.temperature / 100, g.tint / 100, g.vibrance / 100, g.saturation / 100],
              type: 'vec4<f32>',
            },
            uCurve: {
              value: [g.sCurve / 100, g.whites / 100, g.blacks / 100, g.fade / 100],
              type: 'vec4<f32>',
            },
            uFinish: {
              value: [g.grain / 100, g.vignette / 100, height / Math.max(1, width), g.bwMix],
              type: 'vec4<f32>',
            },
            uShadowTint: {
              value: [g.shadowTint[0], g.shadowTint[1], g.shadowTint[2], g.splitBalance],
              type: 'vec4<f32>',
            },
            uHighTint: {
              value: [g.highlightTint[0], g.highlightTint[1], g.highlightTint[2], hasHsl],
              type: 'vec4<f32>',
            },
            uBwWeights: {
              value: [g.bwWeights[0], g.bwWeights[1], g.bwWeights[2], 0],
              type: 'vec4<f32>',
            },
            uHslHue0: {
              value: [g.hsl[0][0], g.hsl[1][0], g.hsl[2][0], g.hsl[3][0]],
              type: 'vec4<f32>',
            },
            uHslHue1: {
              value: [g.hsl[4][0], g.hsl[5][0], g.hsl[6][0], g.hsl[7][0]],
              type: 'vec4<f32>',
            },
            uHslSat0: {
              value: [g.hsl[0][1], g.hsl[1][1], g.hsl[2][1], g.hsl[3][1]],
              type: 'vec4<f32>',
            },
            uHslSat1: {
              value: [g.hsl[4][1], g.hsl[5][1], g.hsl[6][1], g.hsl[7][1]],
              type: 'vec4<f32>',
            },
            uHslLum0: {
              value: [g.hsl[0][2], g.hsl[1][2], g.hsl[2][2], g.hsl[3][2]],
              type: 'vec4<f32>',
            },
            uHslLum1: {
              value: [g.hsl[4][2], g.hsl[5][2], g.hsl[6][2], g.hsl[7][2]],
              type: 'vec4<f32>',
            },
          },
        },
      });
      sprite.filters = [filter];
      renderer.render(sprite);
      ctx.drawImage(renderer.canvas as OffscreenCanvas, 0, 0);
      sprite.destroy({ texture: true, textureSource: true });
      filter.destroy();
      return { canvas: out, backend: 'WebGL' };
    } catch {
      unavailable = true;
      renderer?.destroy();
      renderer = null;
    }
  ctx.drawImage(source, 0, 0);
  const pixels = ctx.getImageData(0, 0, width, height);
  for (let row = 0; row < height; row += 128) {
    const start = row * width * 4,
      end = Math.min(height, row + 128) * width * 4;
    transformPixels(pixels.data.subarray(start, end), g, width, height, row);
    await new Promise((r) => setTimeout(r, 0));
  }
  ctx.putImageData(pixels, 0, 0);
  return { canvas: out, backend: 'CPU' };
}
