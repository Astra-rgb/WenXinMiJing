import { Texture } from 'pixi.js';

export type GeminiVfxKey =
  | 'metal_slash'
  | 'fire_burst'
  | 'fire_pillar'
  | 'wood_vine'
  | 'water_wave'
  | 'earth_quake'
  | 'dark_claw'
  | 'bagua_seal'
  | 'buff_heal'
  | 'buff_shield'
  | 'buff_surge'
  | 'buff_dao';

export interface InkTextureSet {
  crescentSlash: Texture;
  dryBrushRibbon: Texture;
  barbedVine: Texture;
  coreRibbon: Texture;
  flyingSword: Texture;
  iceSpear: Texture;
  fireballCore: Texture;
  flameTongue: Texture;
  inkSplash: Texture;
  slashCutFlash: Texture;
  clawSlash: Texture;
  groundCrack: Texture;
  rockSpike: Texture;
  inkSmoke: Texture;
  sparkStreak: Texture;
  inkDrop: Texture;
  bambooLeaf: Texture;
  sparkMote: Texture;
  rockShard: Texture;
  baguaRing: Texture;
  rippleRing: Texture;
  gemini: Partial<Record<GeminiVfxKey, Texture>>;
  destroy(): void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  return [canvas, ctx];
}

/** 1. 512x256 宋明书法月牙大剑芒：浓墨重背 + 枯笔飞白尾迹 + 极细暖金刃芒 */
function paintCrescentSlash(): Texture {
  const w = 512;
  const h = 256;
  const [canvas, ctx] = makeCanvas(w, h);

  // 外缘宣纸渗墨晕
  const outerGrad = ctx.createLinearGradient(0, 0, w, 0);
  outerGrad.addColorStop(0, 'rgba(20,24,28,0)');
  outerGrad.addColorStop(0.2, 'rgba(20,24,28,0.42)');
  outerGrad.addColorStop(0.65, 'rgba(20,24,28,0.68)');
  outerGrad.addColorStop(1, 'rgba(20,24,28,0)');
  ctx.fillStyle = outerGrad;
  ctx.beginPath();
  ctx.moveTo(26, 224);
  ctx.bezierCurveTo(180, 14, 390, 16, 488, 92);
  ctx.bezierCurveTo(370, 82, 200, 108, 26, 224);
  ctx.closePath();
  ctx.fill();

  // 浓墨月牙主锋（饱和厚重感）
  const bodyGrad = ctx.createLinearGradient(40, 210, 480, 60);
  bodyGrad.addColorStop(0, 'rgba(18,21,26,0)');
  bodyGrad.addColorStop(0.22, 'rgba(18,21,26,0.92)');
  bodyGrad.addColorStop(0.75, 'rgba(18,21,26,0.98)');
  bodyGrad.addColorStop(1, 'rgba(18,21,26,0)');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(34, 218);
  ctx.bezierCurveTo(195, 22, 396, 26, 486, 88);
  ctx.bezierCurveTo(376, 68, 210, 96, 34, 218);
  ctx.closePath();
  ctx.fill();

  // 枯笔飞白尾毫（后缘碎裂拖丝）
  ctx.lineCap = 'round';
  const strokes = [
    { d1: [165, 58], d2: [365, 42], lw: 5.5, a: 0.72, dash: [130, 16, 46, 12] },
    { d1: [185, 76], d2: [375, 58], lw: 4.0, a: 0.62, dash: [96, 18, 36, 14] },
    { d1: [208, 94], d2: [390, 74], lw: 2.8, a: 0.45, dash: [70, 22, 28, 16] },
  ];
  for (const s of strokes) {
    ctx.strokeStyle = `rgba(22,26,31,${s.a})`;
    ctx.lineWidth = s.lw;
    ctx.setLineDash(s.dash);
    ctx.beginPath();
    ctx.moveTo(48, 210);
    ctx.bezierCurveTo(s.d1[0], s.d1[1], s.d2[0], s.d2[1], 472, 92);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // 前缘极细淡金冷冽剑芒高光
  const rimGrad = ctx.createLinearGradient(56, 200, 484, 86);
  rimGrad.addColorStop(0, 'rgba(255,244,210,0)');
  rimGrad.addColorStop(0.32, 'rgba(255,244,210,0.92)');
  rimGrad.addColorStop(0.86, 'rgba(255,250,235,0.98)');
  rimGrad.addColorStop(1, 'rgba(255,244,210,0)');
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(54, 206);
  ctx.bezierCurveTo(205, 24, 398, 28, 486, 88);
  ctx.stroke();

  return Texture.from(canvas);
}

/** 2. 512x128 宽幅枯笔飞白墨带（用于海浪、火弧、重击拖尾） */
function paintDryBrushRibbon(): Texture {
  const w = 512;
  const h = 128;
  const [canvas, ctx] = makeCanvas(w, h);
  const midY = h / 2;

  const washGrad = ctx.createLinearGradient(0, 0, w, 0);
  washGrad.addColorStop(0, 'rgba(255,255,255,0)');
  washGrad.addColorStop(0.14, 'rgba(255,255,255,0.52)');
  washGrad.addColorStop(0.58, 'rgba(255,255,255,0.56)');
  washGrad.addColorStop(0.88, 'rgba(255,255,255,0.24)');
  washGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = washGrad;
  ctx.beginPath();
  ctx.moveTo(0, midY);
  ctx.bezierCurveTo(w * 0.14, 8, w * 0.58, 6, w, midY);
  ctx.bezierCurveTo(w * 0.58, h - 6, w * 0.14, h - 8, 0, midY);
  ctx.closePath();
  ctx.fill();

  const spineGrad = ctx.createLinearGradient(0, 0, w, 0);
  spineGrad.addColorStop(0, 'rgba(255,255,255,0)');
  spineGrad.addColorStop(0.1, 'rgba(255,255,255,0.95)');
  spineGrad.addColorStop(0.65, 'rgba(255,255,255,0.92)');
  spineGrad.addColorStop(0.92, 'rgba(255,255,255,0.38)');
  spineGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = spineGrad;
  ctx.beginPath();
  ctx.moveTo(4, midY);
  ctx.bezierCurveTo(w * 0.18, midY - 30, w * 0.52, midY - 26, w - 6, midY);
  ctx.bezierCurveTo(w * 0.52, midY + 26, w * 0.18, midY + 30, 4, midY);
  ctx.closePath();
  ctx.fill();

  ctx.lineCap = 'round';
  const bristles = [
    { dy: -28, lw: 4, a: 0.72, dash: [140, 14, 48, 12] },
    { dy: -16, lw: 5.5, a: 0.88, dash: [210, 12, 64, 10] },
    { dy: 0, lw: 7.2, a: 0.96, dash: [] },
    { dy: 15, lw: 5.0, a: 0.86, dash: [190, 14, 52, 14] },
    { dy: 28, lw: 3.6, a: 0.68, dash: [120, 18, 42, 16] },
  ];
  for (const b of bristles) {
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.12, `rgba(255,255,255,${b.a})`);
    grad.addColorStop(0.76, `rgba(255,255,255,${(b.a * 0.82).toFixed(2)})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = b.lw;
    ctx.setLineDash(b.dash);
    ctx.beginPath();
    ctx.moveTo(6, midY + b.dy * 0.15);
    ctx.bezierCurveTo(w * 0.25, midY + b.dy, w * 0.65, midY + b.dy * 0.85, w - 8, midY + b.dy * 0.25);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  return Texture.from(canvas);
}

/** 3. 512x96 墨线带刺青藤：深墨勾边 + 松绿主干 + 锋利斜刺与细卷须（彻底替代发光绿线） */
function paintBarbedVine(): Texture {
  const w = 512;
  const h = 96;
  const [canvas, ctx] = makeCanvas(w, h);
  const midY = h / 2;

  // 外层玄墨勾边主藤
  ctx.fillStyle = '#18281c';
  ctx.beginPath();
  ctx.moveTo(4, midY);
  ctx.bezierCurveTo(w * 0.2, midY - 16, w * 0.6, midY - 14, w - 6, midY);
  ctx.bezierCurveTo(w * 0.6, midY + 14, w * 0.2, midY + 16, 4, midY);
  ctx.closePath();
  ctx.fill();

  // 内层石绿藤肉
  const innerGrad = ctx.createLinearGradient(0, midY - 10, 0, midY + 10);
  innerGrad.addColorStop(0, '#5a946b');
  innerGrad.addColorStop(0.45, '#3b734e');
  innerGrad.addColorStop(1, '#1f422b');
  ctx.fillStyle = innerGrad;
  ctx.beginPath();
  ctx.moveTo(10, midY);
  ctx.bezierCurveTo(w * 0.2, midY - 10, w * 0.6, midY - 9, w - 12, midY);
  ctx.bezierCurveTo(w * 0.6, midY + 9, w * 0.2, midY + 10, 10, midY);
  ctx.closePath();
  ctx.fill();

  // 锋利斜刺（上下交替）
  ctx.fillStyle = '#18281c';
  ctx.strokeStyle = '#3b734e';
  ctx.lineWidth = 1.4;
  for (let i = 1; i <= 11; i += 1) {
    const x = (i / 12) * w;
    const dir = i % 2 === 0 ? -1 : 1;
    const env = Math.sin((i / 12) * Math.PI);
    const len = 16 + env * 14;
    ctx.beginPath();
    ctx.moveTo(x - 6, midY + dir * 6);
    ctx.lineTo(x + 12, midY + dir * (6 + len));
    ctx.lineTo(x + 4, midY + dir * 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 细缠绕副须
  ctx.strokeStyle = 'rgba(24,40,28,0.85)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(28, midY);
  for (let x = 28; x < w - 24; x += 12) {
    const t = x / w;
    ctx.lineTo(x, midY + Math.sin(t * Math.PI * 5) * 18 * Math.sin(t * Math.PI));
  }
  ctx.stroke();

  return Texture.from(canvas);
}

/** 4. 256x24 极细灵核高光丝 */
function paintCoreRibbon(): Texture {
  const w = 256;
  const h = 24;
  const [canvas, ctx] = makeCanvas(w, h);
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.2, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.76, 'rgba(255,255,255,0.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.quadraticCurveTo(w * 0.45, h * 0.25, w, h / 2);
  ctx.quadraticCurveTo(w * 0.45, h * 0.75, 0, h / 2);
  ctx.closePath();
  ctx.fill();
  return Texture.from(canvas);
}

/** 5. 256x64 水墨飞剑破空体 */
function paintFlyingSword(): Texture {
  const w = 256;
  const h = 64;
  const [canvas, ctx] = makeCanvas(w, h);
  const cy = h / 2;

  // 尾部水墨气浪
  const wake = ctx.createLinearGradient(0, cy, 175, cy);
  wake.addColorStop(0, 'rgba(24,28,34,0)');
  wake.addColorStop(0.6, 'rgba(24,28,34,0.52)');
  wake.addColorStop(1, 'rgba(220,234,244,0.88)');
  ctx.fillStyle = wake;
  ctx.beginPath();
  ctx.moveTo(4, cy);
  ctx.quadraticCurveTo(96, cy - 18, 178, cy - 4);
  ctx.lineTo(178, cy + 4);
  ctx.quadraticCurveTo(96, cy + 18, 4, cy);
  ctx.closePath();
  ctx.fill();

  // 剑身与剑脊
  ctx.fillStyle = '#dce6ec';
  ctx.strokeStyle = '#1d242b';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(116, cy - 7);
  ctx.lineTo(228, cy - 5);
  ctx.lineTo(250, cy);
  ctx.lineTo(228, cy + 5);
  ctx.lineTo(116, cy + 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 剑格
  ctx.fillStyle = '#c59b47';
  ctx.fillRect(112, cy - 13, 6, 26);

  // 剑脊高光
  ctx.strokeStyle = '#fff9e6';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(120, cy);
  ctx.lineTo(244, cy);
  ctx.stroke();

  return Texture.from(canvas);
}

/** 6. 224x56 玄冰棱枪 */
function paintIceSpear(): Texture {
  const w = 224;
  const h = 56;
  const [canvas, ctx] = makeCanvas(w, h);
  const cy = h / 2;

  const trail = ctx.createLinearGradient(0, cy, 120, cy);
  trail.addColorStop(0, 'rgba(121,166,194,0)');
  trail.addColorStop(1, 'rgba(121,166,194,0.55)');
  ctx.fillStyle = trail;
  ctx.beginPath();
  ctx.moveTo(4, cy);
  ctx.lineTo(122, cy - 12);
  ctx.lineTo(122, cy + 12);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#b9dced';
  ctx.strokeStyle = '#1c3c54';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(76, cy);
  ctx.lineTo(124, cy - 14);
  ctx.lineTo(218, cy);
  ctx.lineTo(124, cy + 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f2fbff';
  ctx.beginPath();
  ctx.moveTo(96, cy);
  ctx.lineTo(128, cy - 8);
  ctx.lineTo(212, cy);
  ctx.closePath();
  ctx.fill();

  return Texture.from(canvas);
}

/** 7. 160x160 烈焰火球核：白金焰心 + 朱砂火冠 + 焦墨卷舌 */
function paintFireballCore(): Texture {
  const s = 160;
  const [canvas, ctx] = makeCanvas(s, s);
  const c = s / 2;

  // 外圈焦墨烟晕
  const soot = ctx.createRadialGradient(c, c, 24, c, c, 74);
  soot.addColorStop(0, 'rgba(38,20,16,0.75)');
  soot.addColorStop(0.65, 'rgba(179,58,46,0.55)');
  soot.addColorStop(1, 'rgba(179,58,46,0)');
  ctx.fillStyle = soot;
  ctx.beginPath();
  ctx.arc(c, c, 74, 0, Math.PI * 2);
  ctx.fill();

  // 朱砂火焰锯齿舌
  ctx.fillStyle = '#d13e28';
  for (let i = 0; i < 8; i += 1) {
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate((i * Math.PI) / 4);
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.quadraticCurveTo(-8, -46, 8, -58);
    ctx.quadraticCurveTo(18, -32, 14, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 炽金焰核
  const core = ctx.createRadialGradient(c, c, 4, c, c, 38);
  core.addColorStop(0, '#fff7dc');
  core.addColorStop(0.42, '#ffbe55');
  core.addColorStop(0.8, '#d94d26');
  core.addColorStop(1, 'rgba(209,62,40,0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(c, c, 38, 0, Math.PI * 2);
  ctx.fill();

  return Texture.from(canvas);
}

/** 8. 128x192 宋明水墨火舌（用于爆燃、火海、火柱叠加） */
function paintFlameTongue(): Texture {
  const w = 128;
  const h = 192;
  const [canvas, ctx] = makeCanvas(w, h);

  // 外缘浓墨焦烟勾廓
  ctx.fillStyle = 'rgba(34,18,14,0.82)';
  ctx.beginPath();
  ctx.moveTo(64, 184);
  ctx.bezierCurveTo(14, 152, 22, 92, 54, 48);
  ctx.bezierCurveTo(64, 30, 72, 16, 66, 6);
  ctx.bezierCurveTo(96, 42, 114, 108, 92, 154);
  ctx.bezierCurveTo(82, 174, 72, 182, 64, 184);
  ctx.closePath();
  ctx.fill();

  // 朱砂烈焰体
  const fireGrad = ctx.createLinearGradient(0, 180, 0, 16);
  fireGrad.addColorStop(0, '#b33a2e');
  fireGrad.addColorStop(0.55, '#e85d2a');
  fireGrad.addColorStop(1, '#f4a242');
  ctx.fillStyle = fireGrad;
  ctx.beginPath();
  ctx.moveTo(64, 176);
  ctx.bezierCurveTo(26, 146, 32, 94, 58, 54);
  ctx.bezierCurveTo(66, 40, 70, 26, 66, 18);
  ctx.bezierCurveTo(88, 50, 102, 108, 84, 148);
  ctx.bezierCurveTo(76, 166, 70, 174, 64, 176);
  ctx.closePath();
  ctx.fill();

  // 炽金焰心
  const innerGrad = ctx.createLinearGradient(0, 170, 0, 72);
  innerGrad.addColorStop(0, '#fff5cf');
  innerGrad.addColorStop(0.65, '#ffd06b');
  innerGrad.addColorStop(1, 'rgba(244,162,66,0)');
  ctx.fillStyle = innerGrad;
  ctx.beginPath();
  ctx.moveTo(64, 168);
  ctx.bezierCurveTo(44, 146, 48, 110, 65, 72);
  ctx.bezierCurveTo(78, 108, 82, 144, 64, 168);
  ctx.closePath();
  ctx.fill();

  return Texture.from(canvas);
}

/** 9. 256x256 炸裂泼墨星爆图（强打击感放射墨棘与飞溅） */
function paintInkSplash(): Texture {
  const s = 256;
  const [canvas, ctx] = makeCanvas(s, s);
  const c = s / 2;

  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  const rays = 18;
  for (let i = 0; i < rays; i += 1) {
    const angle = (i / rays) * Math.PI * 2 + ((i % 3) - 1) * 0.08;
    const len = i % 2 === 0 ? 114 : i % 3 === 0 ? 92 : 66;
    const halfBase = i % 2 === 0 ? 8 : 5;
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, -halfBase);
    ctx.quadraticCurveTo(len * 0.45, -halfBase * 0.45, len, 0);
    ctx.quadraticCurveTo(len * 0.45, halfBase * 0.45, 0, halfBase);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 外围甩出墨滴
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2 + 0.15;
    const r = 74 + (i % 4) * 12;
    ctx.beginPath();
    ctx.ellipse(c + Math.cos(a) * r, c + Math.sin(a) * r, 5 + (i % 3) * 2, 2.5, a, 0, Math.PI * 2);
    ctx.fill();
  }

  return Texture.from(canvas);
}

/** 10. 512x64 瞬闪断空斩痕（命中 95ms 高光闪斩） */
function paintSlashCutFlash(): Texture {
  const w = 512;
  const h = 64;
  const [canvas, ctx] = makeCanvas(w, h);
  const cy = h / 2;

  const glow = ctx.createLinearGradient(0, cy, w, cy);
  glow.addColorStop(0, 'rgba(255,250,232,0)');
  glow.addColorStop(0.5, 'rgba(255,244,204,0.95)');
  glow.addColorStop(1, 'rgba(255,250,232,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.moveTo(4, cy);
  ctx.quadraticCurveTo(w * 0.5, cy - 12, w - 4, cy);
  ctx.quadraticCurveTo(w * 0.5, cy + 12, 4, cy);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(28, cy);
  ctx.quadraticCurveTo(w * 0.5, cy - 4, w - 28, cy);
  ctx.quadraticCurveTo(w * 0.5, cy + 4, 28, cy);
  ctx.closePath();
  ctx.fill();

  return Texture.from(canvas);
}

/** 11. 384x256 三重凶戾兽爪裂痕 */
function paintClawSlash(): Texture {
  const w = 384;
  const h = 256;
  const [canvas, ctx] = makeCanvas(w, h);

  const claws = [
    { y0: 44, y1: 162, curve: -26, thickness: 18 },
    { y0: 76, y1: 198, curve: -32, thickness: 24 },
    { y0: 112, y1: 230, curve: -22, thickness: 16 },
  ];
  for (const cl of claws) {
    const cx = w * 0.52;
    const cy = (cl.y0 + cl.y1) * 0.5 + cl.curve;
    ctx.fillStyle = '#171119';
    ctx.beginPath();
    ctx.moveTo(16, cl.y0);
    ctx.quadraticCurveTo(cx, cy - cl.thickness, w - 16, cl.y1);
    ctx.quadraticCurveTo(cx, cy + cl.thickness * 0.65, 16, cl.y0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#d1436a';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(32, cl.y0 + 3);
    ctx.quadraticCurveTo(cx, cy - cl.thickness * 0.28, w - 30, cl.y1 - 2);
    ctx.stroke();
  }

  return Texture.from(canvas);
}

/** 12. 256x128 地面墨色裂隙 */
function paintGroundCrack(): Texture {
  const w = 256;
  const h = 128;
  const [canvas, ctx] = makeCanvas(w, h);
  const cx = w / 2;
  const cy = h / 2;

  ctx.strokeStyle = '#1c1814';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const branches = [
    [[cx, cy], [cx - 34, cy - 14], [cx - 78, cy - 6], [cx - 114, cy - 22]],
    [[cx, cy], [cx + 38, cy - 10], [cx + 84, cy - 24], [cx + 118, cy - 14]],
    [[cx, cy], [cx - 28, cy + 16], [cx - 70, cy + 28], [cx - 108, cy + 24]],
    [[cx, cy], [cx + 32, cy + 18], [cx + 76, cy + 24], [cx + 112, cy + 36]],
    [[cx, cy], [cx - 8, cy + 26], [cx + 10, cy + 48]],
  ];
  for (const pts of branches) {
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
  }
  return Texture.from(canvas);
}

/** 13. 96x192 宋明斧劈皴岩柱 */
function paintRockSpike(): Texture {
  const w = 96;
  const h = 192;
  const [canvas, ctx] = makeCanvas(w, h);

  ctx.fillStyle = '#5c462b';
  ctx.strokeStyle = '#1c1712';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(14, 186);
  ctx.lineTo(26, 92);
  ctx.lineTo(48, 12);
  ctx.lineTo(74, 84);
  ctx.lineTo(84, 186);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 斧劈皴受光岩面
  ctx.fillStyle = '#b8945e';
  ctx.beginPath();
  ctx.moveTo(48, 16);
  ctx.lineTo(44, 182);
  ctx.lineTo(20, 182);
  ctx.lineTo(29, 94);
  ctx.closePath();
  ctx.fill();

  return Texture.from(canvas);
}

/** 14. 160x160 宣纸水墨烟岚云团 */
function paintInkSmoke(): Texture {
  const s = 160;
  const [canvas, ctx] = makeCanvas(s, s);
  const puffs = [
    [80, 80, 52, 0.45],
    [54, 72, 38, 0.36],
    [104, 76, 40, 0.36],
    [76, 56, 36, 0.32],
    [86, 102, 38, 0.30],
  ];
  for (const [x, y, r, a] of puffs) {
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, `rgba(255,255,255,${a})`);
    grad.addColorStop(0.6, `rgba(255,255,255,${(a * 0.5).toFixed(2)})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return Texture.from(canvas);
}

/** 15. 64x20 高速飞溅火线/金属火花 */
function paintSparkStreak(): Texture {
  const w = 64;
  const h = 20;
  const [canvas, ctx] = makeCanvas(w, h);
  const cy = h / 2;
  const grad = ctx.createLinearGradient(0, cy, w, cy);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.85, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(2, cy);
  ctx.quadraticCurveTo(w * 0.65, cy - 6, w - 2, cy);
  ctx.quadraticCurveTo(w * 0.65, cy + 6, 2, cy);
  ctx.closePath();
  ctx.fill();
  return Texture.from(canvas);
}

/** 泼墨墨滴 */
function paintInkDrop(): Texture {
  const s = 64;
  const [canvas, ctx] = makeCanvas(s, s);
  const c = s / 2;
  const grad = ctx.createRadialGradient(c, c, 2, c, c, 22);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.58, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.88, 'rgba(255,255,255,0.28)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(c, c, 20, 12, -0.32, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  for (const [dx, dy, r] of [[18, -9, 3.6], [-17, 10, 3.0], [13, 14, 2.4], [-14, -13, 2.2]]) {
    ctx.beginPath();
    ctx.arc(c + dx, c + dy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return Texture.from(canvas);
}

/** 水墨竹叶 */
function paintBambooLeaf(): Texture {
  const w = 72;
  const h = 36;
  const [canvas, ctx] = makeCanvas(w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  ctx.beginPath();
  ctx.moveTo(4, h * 0.56);
  ctx.quadraticCurveTo(w * 0.42, 2, w - 4, h * 0.38);
  ctx.quadraticCurveTo(w * 0.52, h - 2, 4, h * 0.56);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(8, h * 0.54);
  ctx.quadraticCurveTo(w * 0.5, h * 0.45, w - 8, h * 0.39);
  ctx.stroke();
  return Texture.from(canvas);
}

/** 菱形星芒 */
function paintSparkMote(): Texture {
  const s = 32;
  const [canvas, ctx] = makeCanvas(s, s);
  const c = s / 2;
  const grad = ctx.createRadialGradient(c, c, 1, c, c, 14);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.75)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(c, 2);
  ctx.lineTo(c + 5, c);
  ctx.lineTo(c, s - 2);
  ctx.lineTo(c - 5, c);
  ctx.closePath();
  ctx.fill();
  return Texture.from(canvas);
}

/** 斧劈皴碎石 */
function paintRockShard(): Texture {
  const s = 56;
  const [canvas, ctx] = makeCanvas(s, s);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.moveTo(14, 9);
  ctx.lineTo(42, 12);
  ctx.lineTo(48, 32);
  ctx.lineTo(30, 48);
  ctx.lineTo(10, 38);
  ctx.closePath();
  ctx.fill();
  return Texture.from(canvas);
}

/** 八卦太极阵印 */
function paintBaguaRing(): Texture {
  const s = 256;
  const [canvas, ctx] = makeCanvas(s, s);
  const c = s / 2;

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.arc(c, c, 114, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.68)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(c, c, 80, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 8; i += 1) {
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate((i * Math.PI) / 4);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3.4;
    for (let row = 0; row < 3; row += 1) {
      const y = -90 - row * 7;
      const isBroken = ((i >> row) & 1) === 1;
      ctx.beginPath();
      if (isBroken) {
        ctx.moveTo(-13, y);
        ctx.lineTo(-3, y);
        ctx.moveTo(3, y);
        ctx.lineTo(13, y);
      } else {
        ctx.moveTo(-13, y);
        ctx.lineTo(13, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(c, c - 20, 20, -Math.PI / 2, Math.PI / 2);
  ctx.arc(c, c + 20, 20, -Math.PI / 2, Math.PI / 2, true);
  ctx.stroke();

  return Texture.from(canvas);
}

/** 墨纹冲击波环 */
function paintRippleRing(): Texture {
  const s = 256;
  const [canvas, ctx] = makeCanvas(s, s);
  const c = s / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 8.5;
  ctx.setLineDash([54, 10, 32, 10, 68, 12]);
  ctx.beginPath();
  ctx.arc(c, c, 98, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.52)';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([28, 14]);
  ctx.beginPath();
  ctx.arc(c, c, 72, 0, Math.PI * 2);
  ctx.stroke();
  return Texture.from(canvas);
}

const GEMINI_VFX_FILES: Record<GeminiVfxKey, string> = {
  metal_slash: './assets/images/vfx/vfx_metal_slash.png',
  fire_burst: './assets/images/vfx/vfx_fire_burst.png',
  fire_pillar: './assets/images/vfx/vfx_fire_pillar.png',
  wood_vine: './assets/images/vfx/vfx_wood_vine.png',
  water_wave: './assets/images/vfx/vfx_water_wave.png',
  earth_quake: './assets/images/vfx/vfx_earth_quake.png',
  dark_claw: './assets/images/vfx/vfx_dark_claw.png',
  bagua_seal: './assets/images/vfx/vfx_bagua_seal.png',
  buff_heal: './assets/images/vfx/vfx_buff_heal.png',
  buff_shield: './assets/images/vfx/vfx_buff_shield.png',
  buff_surge: './assets/images/vfx/vfx_buff_surge.png',
  buff_dao: './assets/images/vfx/vfx_buff_dao.png',
};

function loadImageTexture(url: string): Promise<Texture | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      try {
        resolve(Texture.from(img));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function loadGeminiVfxTextures(): Promise<Partial<Record<GeminiVfxKey, Texture>>> {
  const entries = await Promise.all(
    (Object.keys(GEMINI_VFX_FILES) as GeminiVfxKey[]).map(async (key) => {
      const tex = await loadImageTexture(GEMINI_VFX_FILES[key]);
      return [key, tex] as const;
    }),
  );
  const out: Partial<Record<GeminiVfxKey, Texture>> = {};
  for (const [key, tex] of entries) {
    if (tex) out[key] = tex;
  }
  return out;
}

export function createInkTextureSet(gemini: Partial<Record<GeminiVfxKey, Texture>> = {}): InkTextureSet {
  const crescentSlash = paintCrescentSlash();
  const dryBrushRibbon = paintDryBrushRibbon();
  const barbedVine = paintBarbedVine();
  const coreRibbon = paintCoreRibbon();
  const flyingSword = paintFlyingSword();
  const iceSpear = paintIceSpear();
  const fireballCore = paintFireballCore();
  const flameTongue = paintFlameTongue();
  const inkSplash = paintInkSplash();
  const slashCutFlash = paintSlashCutFlash();
  const clawSlash = paintClawSlash();
  const groundCrack = paintGroundCrack();
  const rockSpike = paintRockSpike();
  const inkSmoke = paintInkSmoke();
  const sparkStreak = paintSparkStreak();
  const inkDrop = paintInkDrop();
  const bambooLeaf = paintBambooLeaf();
  const sparkMote = paintSparkMote();
  const rockShard = paintRockShard();
  const baguaRing = paintBaguaRing();
  const rippleRing = paintRippleRing();

  const all = [
    crescentSlash, dryBrushRibbon, barbedVine, coreRibbon, flyingSword, iceSpear,
    fireballCore, flameTongue, inkSplash, slashCutFlash, clawSlash, groundCrack,
    rockSpike, inkSmoke, sparkStreak, inkDrop, bambooLeaf, sparkMote, rockShard,
    baguaRing, rippleRing,
  ];

  return {
    crescentSlash,
    dryBrushRibbon,
    barbedVine,
    coreRibbon,
    flyingSword,
    iceSpear,
    fireballCore,
    flameTongue,
    inkSplash,
    slashCutFlash,
    clawSlash,
    groundCrack,
    rockSpike,
    inkSmoke,
    sparkStreak,
    inkDrop,
    bambooLeaf,
    sparkMote,
    rockShard,
    baguaRing,
    rippleRing,
    gemini,
    destroy() {
      for (const tex of all) tex.destroy(true);
      for (const tex of Object.values(gemini)) tex?.destroy(true);
    },
  };
}
