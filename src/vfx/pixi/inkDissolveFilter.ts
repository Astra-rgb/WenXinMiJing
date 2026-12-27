import { Filter, GlProgram, UniformGroup } from 'pixi.js';

const INK_FILTER_VERT = `
in vec2 aPosition;
out vec2 vTextureCoord;

uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;

vec4 filterVertexPosition(void) {
  vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
  position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  return vec4(position, 0.0, 1.0);
}

vec2 filterTextureCoord(void) {
  return aPosition * (uOutputFrame.zw * uInputSize.zw);
}

void main(void) {
  gl_Position = filterVertexPosition();
  vTextureCoord = filterTextureCoord();
}
`;

const INK_DISSOLVE_FRAG = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform float uDissolve;
uniform float uSeed;
uniform vec3 uEdgeColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float xuanPaperFbm(vec2 p) {
  float v = 0.0;
  float amp = 0.55;
  v += amp * valueNoise(p);
  p *= 2.15;
  amp *= 0.5;
  v += amp * valueNoise(p);
  p *= 2.25;
  amp *= 0.5;
  v += amp * valueNoise(p);
  return v;
}

void main(void) {
  vec4 tex = texture(uTexture, vTextureCoord);
  if (tex.a <= 0.002) {
    finalColor = vec4(0.0);
    return;
  }
  if (uDissolve <= 0.001) {
    finalColor = tex;
    return;
  }

  vec2 fiberUv = gl_FragCoord.xy * 0.058 + vec2(uSeed * 19.3, uSeed * 7.1);
  float grain = xuanPaperFbm(fiberUv);
  float threshold = uDissolve * 1.16 - 0.08;
  float mask = smoothstep(threshold - 0.14, threshold + 0.12, grain);
  float rim = smoothstep(threshold - 0.02, threshold + 0.10, grain) * (1.0 - smoothstep(threshold + 0.10, threshold + 0.24, grain));

  vec3 rgb = tex.rgb / tex.a;
  rgb = mix(rgb, uEdgeColor, rim * 0.52);
  float alpha = tex.a * mask;
  finalColor = vec4(rgb * alpha, alpha);
}
`;

export interface InkDissolveHandle {
  filter: Filter;
  setProgress(progress: number): void;
}

/** 创建宣纸纤维噪点渗墨溶解 WebGL 滤镜；若显卡不支持自定义着色器则返回 null 自动回退 */
export function createInkDissolveFilter(
  edgeColorRgb: [number, number, number],
  seed = Math.random() * 100,
): InkDissolveHandle | null {
  try {
    const uniforms = new UniformGroup({
      uDissolve: { value: 0, type: 'f32' },
      uSeed: { value: seed, type: 'f32' },
      uEdgeColor: { value: edgeColorRgb, type: 'vec3<f32>' },
    });
    const glProgram = GlProgram.from({
      vertex: INK_FILTER_VERT,
      fragment: INK_DISSOLVE_FRAG,
      name: 'wxmj-ink-dissolve',
    });
    const filter = new Filter({
      glProgram,
      padding: 12,
      resources: {
        dissolveUniforms: uniforms,
      },
    });
    return {
      filter,
      setProgress(progress: number) {
        uniforms.uniforms.uDissolve = Math.min(1, Math.max(0, progress));
      },
    };
  } catch {
    return null;
  }
}
