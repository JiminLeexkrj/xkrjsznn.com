import { drawRelayPortal } from "./relay-portal";

export const RELAY_CINEMATIC_MS = 4950;
export const RELAY_REDUCED_MS = 480;
export const RELAY_FADE_AT = 4270;
const FINISHER_AT = 2300;
const ASSET_ROOT = "/landing/neon";
const CEL_SIZE = 192;
const CEL_COLUMNS = 4;
const CEL_DRAW_SIZE = 76;
const CEL_ORIGIN = { x: 38, y: 63.33 };

type RelayImages = {
  poses?: HTMLImageElement;
  brush?: HTMLImageElement;
  stances?: HTMLImageElement;
  comet?: HTMLImageElement;
  firework?: HTMLImageElement;
  gateRim?: HTMLImageElement;
  gateCurrent?: HTMLImageElement;
  walk?: HTMLImageElement;
};

function loadImage(src: string) {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => image, () => undefined);
}

let imagesPromise: Promise<RelayImages> | undefined;
export function loadRelayImages(walkSprite: string) {
  imagesPromise ??= Promise.all([
    loadImage(`${ASSET_ROOT}/relay-sword-poses.webp`),
    loadImage(`${ASSET_ROOT}/relay-sword-brush.webp`),
    loadImage(`${ASSET_ROOT}/relay-impact-poses.webp`),
    loadImage(`${ASSET_ROOT}/relay-comet.webp`),
    loadImage(`${ASSET_ROOT}/relay-firework.webp`),
    loadImage(`${ASSET_ROOT}/relay-gate-rim.webp`),
    loadImage(`${ASSET_ROOT}/relay-gate-current.webp`),
    loadImage(walkSprite),
  ]).then(([poses, brush, stances, comet, firework, gateRim, gateCurrent, walk]) => ({
    poses, brush, stances, comet, firework, gateRim, gateCurrent, walk,
  }));
  return imagesPromise;
}

// 발을 딛는 준비 자세를 먼저 보여 주고, 칼이 뻗는 그림은 높은 속도에서 짧게 잡는다.
const CELS = [
  [0, 0], [285, 1], [515, 2], [629, 3], [687, 4],
  [754, 1], [795, 2], [836, 3], [901, 4],
  [952, 1], [1006, 5], [1084, 6], [1197, 7], [1295, 6],
  [1403, 9], [1481, 10], [1535, 1], [1609, 2], [1658, 3], [1737, 4],
  [1850, 1], [1936, 5], [2063, 7], [2125, 8],
  [2250, 9], [2341, 10], [2605, 4], [2910, 11],
  [3930, 0],
] as const;

// 짧은 준비·베기 그림을 기본 셀 사이에 끼우고 마지막 착지 자세는 길게 잡는다.
const IMPACT_CELS = [
  { from: 481, to: 515, cel: 0 },
  { from: 644, to: 686, cel: 1 },
  { from: 754, to: 798, cel: 0 },
  { from: 850, to: 888, cel: 1 },
  { from: 1218, to: 1295, cel: 2 },
  { from: 1543, to: 1609, cel: 0 },
  { from: 1674, to: 1725, cel: 1 },
  { from: 2294, to: 2344, cel: 1 },
  { from: 2344, to: 2520, cel: 3 },
];

// 스프라이트 셀 안의 칼끝 좌표. 칼을 집어넣은 셀에는 연결할 섬광이 없다.
const CEL_TIPS = [
  null, [34, 136], [42, 137], [178, 139],
  [169, 149], [147, 52], [173, 98], [132, 70],
  [99, 48], [164, 150], [165, 159], null,
] as const;
const BLADE_RELEASES = [629, 836, 1006, 1295, 1403, 1658, 2341];
const IMPACT_TIPS = [[45, 65], [168, 153], [149, 62], [164, 156]] as const;

type Pose = {
  x: number;
  y: number;
  lean: number;
  reach: number;
  lift: number;
  blade: number;
  drawn: number;
  spread: number;
  facing: number;
};

// 발도, 횡베기, 공중 회전, 납도. x와 y는 중계탑 옥상 위의 맵 좌표다.
// [ms, x, y, 몸 기울기, 손의 전후/상하, 칼 각도/노출, 보폭, 방향]
const POSES = [
  [0, -18, 0, 0, 7, 20, -126, 0, 5, 1],
  [255, -24, 0, 5, 2, 18, -140, 0, 7, 1],
  [536, -37, 0, -12, -14, 14, -174, 0.25, 14, 1],
  [590, -30, 0, 4, 0, 25, -128, 1, 20, 1],
  [676, 44, -2, 27, 29, 27, -14, 1, 28, 1],
  [730, 47, 0, 20, 21, 15, 28, 1, 22, 1],
  [786, 45, 0, -7, -15, 15, -167, 1, 13, -1],
  [879, -42, -5, 25, 27, 16, 21, 1, 27, -1],
  [935, -49, 0, 18, 22, 13, 43, 1, 23, -1],
  [980, -43, 0, 5, -7, 12, 129, 1, 16, 1],
  [1090, 9, -54, 25, 19, 38, -31, 1, 18, 1],
  [1188, 41, -78, 19, 23, 29, 64, 1, 11, 1],
  [1298, 8, -87, 6, 20, 31, 192, 1, 12, 1],
  [1415, -37, -54, 12, 25, 30, 332, 1, 16, -1],
  [1520, -51, 0, 24, 21, 13, 391, 1, 26, -1],
  [1590, -46, 0, -12, -16, 14, 194, 1, 12, 1],
  [1700, 48, -4, 26, 26, 13, 378, 1, 28, 1],
  [1810, 45, 0, 9, 16, 18, 403, 1, 15, 1],
  [1990, 17, -64, -13, -6, 33, 258, 1, 11, -1],
  [2125, 6, -103, -8, -5, 47, 265, 1, 8, -1],
  [2250, 6, -103, -8, -5, 47, 265, 1, 8, -1],
  [2345, -7, 0, 27, 22, 9, 425, 1, 32, -1],
  [2465, -7, 0, 27, 22, 9, 425, 1, 32, -1],
  [2720, -24, 0, 11, 16, 17, 396, 1, 15, -1],
  [2960, -34, 0, 0, 9, 20, 312, 1, 9, 1],
  [3220, -36, 0, 0, 1, 18, 223, 0.72, 6, 1],
  [3450, -36, 0, 0, -8, 16, 213, 0, 6, 1],
  [3880, -35, 0, 0, 7, 20, 236, 0, 5, 1],
  [4080, -21, 0, 8, 9, 18, 236, 0, 14, 1],
  [4320, 8, 0, 5, 7, 20, 236, 0, 7, 1],
] as const;

const CUTS = [
  { at: 640, bladeAt: 628, draw: 109, life: 408, weight: 1.02, color: "80,228,255", points: [[-126, -32], [-64, -54], [65, -48], [148, -15]] },
  { at: 848, bladeAt: 835, draw: 100, life: 412, weight: 0.96, color: "235,107,255", points: [[139, -43], [65, -19], [-53, -8], [-146, -29]] },
  { at: 1060, bladeAt: 1007, draw: 145, life: 482, weight: 1.02, color: "117,170,255", points: [[-88, -8], [-63, -95], [6, -144], [111, -121]] },
  { at: 1242, bladeAt: 1242, draw: 190, life: 505, weight: 1.22, color: "187,127,255", points: [[124, -146], [63, -217], [-97, -159], [-125, -54]] },
  { at: 1418, bladeAt: 1404, draw: 135, life: 452, weight: 1.1, color: "113,254,248", points: [[105, -82], [73, -22], [-51, 11], [-139, -49]] },
  { at: 1672, bladeAt: 1657, draw: 103, life: 447, weight: 1.13, color: "247,118,255", points: [[-140, -25], [-53, -50], [74, -19], [160, -31]] },
  { at: 2310, bladeAt: 2249, draw: 102, life: 735, weight: 1.95, color: "207,160,255", points: [[63, -207], [58, -149], [16, -78], [-125, 8]] },
  { at: 2350, bladeAt: null, draw: 112, life: 690, weight: 1.71, color: "114,220,255", points: [[-107, -152], [-69, -97], [30, -56], [132, 3]] },
] as const;

// x/y는 옥상 기준 위치다. 느린 불씨는 센 박자 뒤에 한 번 더 터진다.
const FIREWORKS = [
  { at: 674, x: 46, y: -12, size: 88, life: 285, angle: 0.24 },
  { at: 874, x: -47, y: -11, size: 76, life: 262, angle: -0.22 },
  { at: 1114, x: 22, y: -87, size: 64, life: 220, angle: 0.8 },
  { at: 1398, x: -35, y: -86, size: 97, life: 294, angle: -0.85 },
  { at: 1694, x: 41, y: -10, size: 118, life: 323, angle: 0.25 },
  { at: 2341, x: -8, y: -3, size: 254, life: 637, angle: 0 },
  { at: 2405, x: 72, y: -13, size: 126, life: 532, angle: 0.38 },
  { at: 2458, x: -87, y: -12, size: 118, life: 495, angle: -0.34 },
] as const;

const COMET_SWEEPS = [
  { at: 633, life: 223, x: 31, y: -31, width: 183, angle: -0.18, turn: 0.21, mirror: false },
  { at: 836, life: 196, x: -16, y: -31, width: 169, angle: 0.24, turn: -0.17, mirror: true },
  { at: 1215, life: 405, x: 13, y: -97, width: 233, angle: -0.57, turn: 1.66, mirror: true },
  { at: 2304, life: 317, x: 1, y: -77, width: 238, angle: -0.97, turn: 0.26, mirror: false },
] as const;

const CAMERA_BEATS = [
  [668, 6.5], [873, 4.7], [1100, 4.2], [1350, 6], [1700, 7],
  [FINISHER_AT + 55, 14], [2405, 3.8], [2458, 2.5],
] as const;

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
const rgba = (color: string, alpha: number) => `rgba(${color},${clamp(alpha)})`;

export function relayImpact(time: number) {
  let joltX = 0;
  let joltY = 0;
  let kick = 0;
  let tilt = 0;
  for (const [index, [at, power]] of CAMERA_BEATS.entries()) {
    const elapsed = time - at;
    if (elapsed < 0 || elapsed > 195) continue;
    const decay = (1 - elapsed / 195) ** 2;
    joltX += (index % 2 ? -1 : 1) * power * decay;
    joltY += Math.sin(elapsed / 17) * power * 0.52 * decay;
    kick += decay * power * 0.004;
    tilt += (index % 2 ? 1 : -1) * decay * power * 0.043;
  }
  return { joltX, joltY, kick, tilt };
}

function poseAt(time: number, startX: number): Pose {
  const index = POSES.findIndex(([at]) => at > time);
  const a = POSES[index === -1 ? POSES.length - 1 : index - 1];
  const b = index === -1 ? a : POSES[index];
  const progress = a === b ? 0 : (time - a[0]) / (b[0] - a[0]);
  const t = b[0] - a[0] < 115 ? progress : ease(progress);
  const x = mix(a[1], b[1], t);
  return {
    x: mix(startX, x, ease(clamp(time / 400))),
    y: mix(a[2], b[2], t),
    lean: mix(a[3], b[3], t),
    reach: mix(a[4], b[4], t),
    lift: mix(a[5], b[5], t),
    blade: mix(a[6], b[6], t),
    drawn: mix(a[7], b[7], t),
    spread: mix(a[8], b[8], t),
    facing: a[9],
  };
}

function celAt(time: number) {
  let index = CELS.length - 1;
  while (index > 0 && CELS[index][0] > time) index--;
  return CELS[index][1];
}

function impactCelAt(time: number) {
  return IMPACT_CELS.find(({ from, to }) => from <= time && time < to)?.cel;
}

function rollAt(time: number) {
  return ease(clamp((time - 1140) / 325)) * Math.PI * 2;
}

function bladeTip(pose: Pose, time: number, hasStances: boolean): [number, number] | null {
  const impact = hasStances ? impactCelAt(time) : undefined;
  const tip = impact === undefined ? CEL_TIPS[celAt(time)] : IMPACT_TIPS[impact];
  if (!tip) return null;
  const unit = CEL_DRAW_SIZE / CEL_SIZE;
  const x = (tip[0] * unit - CEL_ORIGIN.x) * pose.facing;
  const y = tip[1] * unit - CEL_ORIGIN.y + 22;
  const angle = rollAt(time);
  return [
    pose.x + x * Math.cos(angle) - y * Math.sin(angle),
    pose.y - 22 + x * Math.sin(angle) + y * Math.cos(angle),
  ];
}

function stroke(ctx: CanvasRenderingContext2D, width: number, color: string, ...points: [number, number][]) {
  ctx.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function drawWanderer(ctx: CanvasRenderingContext2D, pose: Pose, time: number, alpha: number, images: RelayImages) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.translate(0, -22);
  ctx.rotate(rollAt(time));
  ctx.translate(0, 22);
  ctx.scale(pose.facing, 1);
  ctx.globalAlpha = alpha;
  if (images.walk && time >= 3920 && time < 4360) {
    const frame = 8 + Math.floor((time - 3920) / 72) % 8;
    ctx.shadowColor = "rgba(152,193,255,0.72)";
    ctx.shadowBlur = 9 * alpha;
    ctx.drawImage(images.walk, frame * 128, 0, 128, 128, -32, -58, 64, 64);
    ctx.restore();
    return;
  }
  const impact = images.stances ? impactCelAt(time) : undefined;
  const atlas = impact === undefined ? images.poses : images.stances;
  if (atlas) {
    const cel = impact ?? celAt(time);
    ctx.shadowColor = "rgba(135,204,255,0.72)";
    ctx.shadowBlur = 10 * alpha;
    ctx.drawImage(
      atlas, (cel % CEL_COLUMNS) * CEL_SIZE, Math.floor(cel / CEL_COLUMNS) * CEL_SIZE, CEL_SIZE, CEL_SIZE,
      -CEL_ORIGIN.x, -CEL_ORIGIN.y, CEL_DRAW_SIZE, CEL_DRAW_SIZE,
    );
    ctx.restore();
    return;
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const { lean, spread, reach, lift, drawn } = pose;
  const hip = lean * 0.18;
  const head = hip + lean * 0.35;
  const waist = -16 + Math.min(spread, 19) * 0.22;
  const headY = waist - 16;
  const hair = Math.sin(time / 54) * (2 + spread * 0.14) - Math.min(lean, 25) * 0.48;
  const cloth = Math.sin(time / 67) * (1.4 + spread * 0.14) - lean * 0.61;

  const aura = ctx.createRadialGradient(head, -21, 0, head, -21, 31);
  aura.addColorStop(0, "rgba(126,199,255,0.29)");
  aura.addColorStop(1, "rgba(126,199,255,0)");
  ctx.fillStyle = aura;
  ctx.fillRect(-36, -54, 72, 63);
  ctx.fillStyle = "#fff";
  stroke(ctx, 4.2, "#fff", [hip, waist], [-spread * 0.42, -8], [-spread * 0.5, -1.9]);
  stroke(ctx, 4.4, "#fff", [hip + 1, waist], [spread * 0.45, -8], [spread * 0.6, -1.9]);
  ctx.beginPath();
  ctx.moveTo(head - 4, headY + 4);
  ctx.bezierCurveTo(head - 18, headY - 9, head - 25, headY + hair, head - 22, headY + 16 + hair);
  ctx.quadraticCurveTo(head - 20, headY + 7 + hair, head - 15, headY + 10 + hair);
  ctx.quadraticCurveTo(head - 17, headY + 14 + hair, head - 15, headY + 21 + hair);
  ctx.quadraticCurveTo(head - 11, headY + 6, head - 6, headY + 6);
  ctx.closePath();
  ctx.ellipse(head, headY, 8.9, 9.4, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(head - 5, headY + 7);
  ctx.quadraticCurveTo(hip - 6, waist - 3, hip - 5, waist + 2);
  ctx.quadraticCurveTo(hip - 10 + cloth, -9, hip - 9 + cloth, -4);
  ctx.quadraticCurveTo(hip + 2, -4 + cloth * 0.2, hip + 10 + cloth * 0.32, -6);
  ctx.quadraticCurveTo(hip + 6, waist + 1, hip + 5, waist - 1);
  ctx.lineTo(head + 5, headY + 7);
  ctx.closePath();
  ctx.moveTo(hip - 5, waist + 2);
  ctx.bezierCurveTo(hip - 12, waist + 2, hip - 12 + cloth, waist + 6, hip - 21 + cloth, waist + 5);
  ctx.quadraticCurveTo(hip - 13 + cloth, waist + 11, hip - 5, waist + 4);
  ctx.closePath();
  ctx.fill();
  const hand: [number, number] = [reach + hip, -lift];
  stroke(ctx, 5.7, "#fff", [head + 3, headY + 9], [mix(hip, hand[0], 0.58), mix(waist - 4, hand[1], 0.6) + 2.7], hand);

  if (drawn > 0.05) {
    const angle = pose.blade * Math.PI / 180;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const [x, y] = hand;
    const length = 7 + drawn * 34;
    ctx.shadowColor = "#df9aff";
    ctx.shadowBlur = 12 * alpha;
    ctx.beginPath();
    ctx.moveTo(x - dy * 1.7, y + dx * 1.7);
    ctx.quadraticCurveTo(x + dx * length * 0.58 - dy * 1.3, y + dy * length * 0.58 + dx * 1.3, x + dx * length, y + dy * length);
    ctx.lineTo(x + dy * 1.25, y - dx * 1.25);
    ctx.closePath();
    ctx.fill();
    stroke(ctx, 2, "#f8e7ff", [x - dy * 4, y + dx * 4], [x + dy * 4, y - dx * 4]);
  }
  ctx.restore();
}

function drawBladeGlint(ctx: CanvasRenderingContext2D, pose: Pose, time: number, hasStances: boolean) {
  const release = BLADE_RELEASES.find((beat) => time >= beat && time < beat + 93);
  if (release === undefined) return;
  const tip = bladeTip(pose, time, hasStances);
  if (!tip) return;
  const [x, y] = tip;
  const energy = (1 - (time - release) / 93) ** 1.65;
  const reach = 7 + energy * 10;
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.lineCap = "round";
  ctx.shadowColor = "#a9d7ff";
  ctx.shadowBlur = 12 * energy;
  stroke(ctx, 1.2, rgba("241,251,255", energy), [x - reach, y + reach * 0.25], [x + reach, y - reach * 0.25]);
  stroke(ctx, 0.7, rgba("188,210,255", energy), [x - reach * 0.12, y - reach * 0.48], [x + reach * 0.12, y + reach * 0.48]);
  ctx.restore();
}

function drawCut(ctx: CanvasRenderingContext2D, time: number, cut: (typeof CUTS)[number], startX: number, images: RelayImages) {
  const elapsed = time - cut.at;
  if (elapsed < 0 || elapsed >= cut.life) return;
  const advance = 1 - (1 - clamp(elapsed / cut.draw)) ** 2.7;
  const fade = 1 - ease(clamp((elapsed - cut.draw * 0.55) / (cut.life - cut.draw * 0.55)));
  const { brush } = images;
  const [origin, controlA, controlB, d] = cut.points;
  const at = cut.bladeAt;
  const a = (images.poses && at !== null ? bladeTip(poseAt(at, startX), at, !!images.stances) : null) ?? origin;
  const deltaX = a[0] - origin[0];
  const deltaY = a[1] - origin[1];
  const b = [controlA[0] + deltaX * 0.52, controlA[1] + deltaY * 0.52];
  const c = [controlB[0] + deltaX * 0.18, controlB[1] + deltaY * 0.18];
  function pointAt(t: number): [number, number] {
    const u = 1 - t;
    return [
      u ** 3 * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t ** 3 * d[0],
      u ** 3 * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t ** 3 * d[1],
    ];
  }
  const points = Array.from({ length: 41 }, (_, index) => pointAt(index / 40 * advance));
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = rgba(cut.color, fade * 0.95);
  ctx.shadowBlur = 20 * cut.weight;
  stroke(ctx, 8 * cut.weight, rgba(cut.color, fade * (brush ? 0.29 : 0.46)), ...points);

  const gradient = ctx.createLinearGradient(a[0], a[1], d[0], d[1]);
  gradient.addColorStop(0, rgba(cut.color, fade * 0.3));
  gradient.addColorStop(0.43, rgba(cut.color, fade * (brush ? 0.62 : 0.9)));
  gradient.addColorStop(0.76, rgba("240,247,255", fade * (brush ? 0.65 : 0.95)));
  gradient.addColorStop(1, rgba(cut.color, fade * 0.52));
  ctx.fillStyle = gradient;
  ctx.beginPath();
  points.forEach(([x, y], index) => {
    const previous = points[Math.max(0, index - 1)];
    const next = points[Math.min(points.length - 1, index + 1)];
    const dx = next[0] - previous[0];
    const dy = next[1] - previous[1];
    const grain = 0.86 + 0.14 * Math.cos(index * 1.32 + cut.at);
    const width = Math.sin(index * Math.PI / (points.length - 1)) ** 1.25 * (5 + 12 * fade) * cut.weight * grain;
    const length = Math.hypot(dx, dy) || 1;
    const px = x - dy / length * width;
    const py = y + dx / length * width;
    if (index === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  for (let index = points.length - 1; index >= 0; index--) {
    ctx.lineTo(...points[index]);
  }
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  stroke(ctx, 1.25 * cut.weight, rgba("250,254,255", fade * (brush ? 0.61 : 0.94)), ...points);
  if (brush) {
    // 실제 붓결을 검의 속도와 접선에 맞춰 구간별로 찍어 곡선을 이어 준다.
    for (let dab = 0; dab < 6; dab++) {
      const along = advance - dab * 0.15;
      if (along <= 0.025) break;
      const [x, y] = pointAt(along);
      const [rearX, rearY] = pointAt(Math.max(0, along - 0.125));
      const length = Math.hypot(x - rearX, y - rearY);
      if (length < 2) continue;
      const width = (length * 2.04 + 17) * (1 + 0.12 * (cut.weight - 1));
      const height = (8 + Math.sin(along * Math.PI) * 16) * cut.weight;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(y - rearY, x - rearX));
      ctx.globalAlpha = fade * (0.56 - dab * 0.038) * Math.min(1, advance * 4);
      ctx.shadowColor = rgba(cut.color, 0.84);
      ctx.shadowBlur = 12 * cut.weight;
      ctx.drawImage(brush, -width * 0.76, -height * 0.47, width, height);
      ctx.restore();
    }
  }
  const echo = points.slice(4, 35).map(([x, y], i): [number, number] => [x, y - Math.sin(i * Math.PI / 30) * 13 * cut.weight]);
  stroke(ctx, 0.7, rgba(cut.color, fade * 0.7), ...echo);
  for (let i = 0; i < 7; i++) {
    const tail = 0.18 + i * 0.083;
    if (tail >= advance) continue;
    const [x, y] = pointAt(tail);
    const [tx, ty] = pointAt(Math.min(advance, tail + 0.06 + (i % 3) * 0.022));
    const drift = ((i % 3) - 1) * (9 + elapsed * 0.045) + 8;
    stroke(ctx, i % 3 === 0 ? 1.5 : 0.75, rgba(cut.color, fade * 0.62), [x, y + drift], [tx, ty + drift * 1.18]);
  }
  if (elapsed < 200) {
    const [x, y] = points[points.length - 1];
    const blink = 1 - elapsed / 200;
    const glint = ctx.createRadialGradient(x, y, 0, x, y, 28);
    glint.addColorStop(0, rgba("248,250,255", blink * 0.72));
    glint.addColorStop(0.38, rgba(cut.color, blink * 0.34));
    glint.addColorStop(1, rgba(cut.color, 0));
    ctx.fillStyle = glint;
    ctx.fillRect(x - 28, y - 28, 56, 56);
  }

  for (let i = 0; i < 46; i++) {
    const along = ((i * 17) % 47) / 47;
    if (along > advance) continue;
    const age = (elapsed - cut.draw * (1 - (1 - along) ** (1 / 2.7))) / 1000;
    const angle = (i * 2.399 + cut.at * 0.01) % (Math.PI * 2);
    const speed = 43 + (i * 31) % 198;
    const start = pointAt(along);
    const x = start[0] + Math.cos(angle) * age * speed;
    const y = start[1] + Math.sin(angle) * age * speed + age * age * 58;
    stroke(ctx, i % 5 === 0 ? 1.5 : 0.7, rgba(cut.color, fade * (0.4 + (i % 4) * 0.14) * clamp(age * 29)),
      [x, y], [x - Math.cos(angle) * speed * 0.025, y - Math.sin(angle) * speed * 0.025]);
  }
  ctx.restore();
}

/** 공중 회전을 감싸는 바람과, 얇은 속도선으로 잡는 연타의 방향. */
function drawStorm(ctx: CanvasRenderingContext2D, time: number) {
  const rush = ease(clamp((time - 490) / 135)) * (1 - ease(clamp((time - 1740) / 275)));
  const vortex = ease(clamp((time - 990) / 230)) * (1 - ease(clamp((time - 1460) / 420)));
  const charge = ease(clamp((time - 1920) / 235)) * (1 - ease(clamp((time - 2230) / 115)));
  if (!(rush || vortex || charge)) return;

  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.lineCap = "round";
  for (let i = 0; i < 32; i++) {
    const lane = (i * 19) % 197;
    const phase = (time * (0.36 + (i % 5) * 0.15) + i * 61) % 480;
    const x = (i % 3 === 0 ? phase : 480 - phase) - 240;
    const y = -179 + lane;
    const length = 10 + (i * 29) % 63;
    const opacity = rush * Math.sin(phase * Math.PI / 480) * (0.09 + (i % 5) * 0.069);
    stroke(ctx, i % 4 === 0 ? 1.5 : 0.55, rgba(i % 3 ? "129,205,255" : "234,155,255", opacity),
      [x, y], [x + length, y - length * 0.09]);
  }

  for (let i = 0; i < 4; i++) {
    const spin = time * 0.009 - i * 0.69;
    const radius = 86 + i * 18;
    ctx.beginPath();
    ctx.ellipse(2, -72 - i * 7, radius, 18 + i * 8, -0.25 + i * 0.12, spin, spin + 2.05);
    ctx.strokeStyle = rgba(i % 2 ? "217,144,255" : "102,232,255", vortex * (0.61 - i * 0.09));
    ctx.lineWidth = 2.5 - i * 0.47;
    ctx.stroke();
  }

  const axis: [number, number] = [8, -133];
  for (let i = 0; i < 22; i++) {
    const angle = i * 2.399;
    const distance = 7 + ((i * 31 - time * 0.22) % 144 + 144) % 144;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const opacity = charge * Math.sin(distance * Math.PI / 152) * 0.69;
    stroke(ctx, i % 4 === 0 ? 1.3 : 0.58, rgba(i % 2 ? "160,185,255" : "250,178,255", opacity),
      [axis[0] + dx * distance, axis[1] + dy * distance],
      [axis[0] + dx * (distance + 12), axis[1] + dy * (distance + 12)]);
  }
  ctx.restore();
}

function drawFinisher(ctx: CanvasRenderingContext2D, time: number) {
  const age = (time - (FINISHER_AT + 38)) / 1000;
  if (age < 0 || age > 1.06) return;
  const fade = (1 - clamp(age / 1.06)) ** 1.65;
  const burst = (1 - clamp(age / 0.24)) ** 2;
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  const flare = ctx.createRadialGradient(-7, -36, 0, -7, -36, 110 + age * 74);
  flare.addColorStop(0, rgba("226,203,255", burst * 0.74));
  flare.addColorStop(0.21, rgba("182,118,255", (fade * 0.23 + burst * 0.24)));
  flare.addColorStop(1, "transparent");
  ctx.fillStyle = flare;
  ctx.fillRect(-206, -230, 398, 360);
  ctx.lineCap = "round";
  stroke(ctx, 1.9 + burst * 2, rgba("249,228,255", burst), [-135, -36], [-7, -36], [144, -36]);
  stroke(ctx, 0.9, rgba("185,228,255", burst * 0.85), [-7, -101], [-7, 14]);
  for (let i = 0; i < 3; i++) {
    const progress = clamp((age - i * 0.061) / 0.72);
    if (!progress) continue;
    const radius = 9 + (1 - (1 - progress) ** 3) * (122 + i * 22);
    ctx.beginPath();
    ctx.ellipse(-7, 0, radius, radius * 0.105, 0, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(i % 2 ? "125,214,255" : "241,157,255", fade * (1 - progress) * 0.83);
    ctx.lineWidth = 1.3 - i * 0.26;
    ctx.stroke();
  }
  for (let i = 0; i < 55; i++) {
    const dx = ((i * 71) % 209) - 104;
    const dy = -38 - (i * 17) % 152;
    const x = -7 + dx * age * 2.6;
    const y = -2 + dy * age + age * age * 138;
    const color = i % 3 ? "229,164,255" : "151,236,255";
    if (y > 12) continue;
    stroke(ctx, i % 7 === 0 ? 1.8 : 0.85, rgba(color, fade * (0.45 + i % 5 * 0.12)), [x, y], [x - dx * 0.045, y - dy * 0.043]);
  }
  ctx.restore();
}

function drawImpactImages(ctx: CanvasRenderingContext2D, time: number, image: HTMLImageElement) {
  const aspect = image.naturalHeight / image.naturalWidth;
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (const beat of FIREWORKS) {
    const age = time - beat.at;
    if (age <= 0 || age >= beat.life) continue;
    const progress = age / beat.life;
    const size = beat.size * (0.29 + (1 - (1 - progress) ** 3.8) * 0.84);
    const fade = (1 - progress) ** 1.72;
    const height = size * aspect;
    ctx.save();
    ctx.translate(beat.x, beat.y + progress * 7);
    ctx.rotate(beat.angle + progress * (beat.angle > 0 ? 0.13 : -0.13));
    ctx.globalAlpha = ease(clamp(age / 22)) * fade;
    ctx.drawImage(image, -size / 2, -height * 0.92, size, height);
    ctx.restore();
  }
  ctx.restore();
}

function drawCometSweeps(ctx: CanvasRenderingContext2D, time: number, image: HTMLImageElement) {
  const aspect = image.naturalHeight / image.naturalWidth;
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (const move of COMET_SWEEPS) {
    const age = time - move.at;
    if (age <= 0 || age >= move.life) continue;
    const progress = age / move.life;
    const stretch = 0.43 + 0.57 * (1 - (1 - progress) ** 3.6);
    const size = move.width * stretch;
    const height = size * aspect;
    ctx.save();
    ctx.translate(move.x + (move.mirror ? -1 : 1) * progress * 24, move.y + progress * 12);
    ctx.rotate(move.angle + ease(progress) * move.turn);
    if (move.mirror) ctx.scale(-1, 1);
    ctx.globalAlpha = 0.84 * ease(clamp(age / 36)) * (1 - progress) ** 1.24;
    ctx.drawImage(image, -size / 2, -height / 2, size, height);
    ctx.restore();
  }
  ctx.restore();
}

export function createRelayCinematic(canvas: HTMLCanvasElement, images: RelayImages = {}) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  return {
    draw(time: number, startX: number, x: number, y: number, scale: number) {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const density = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.round(width * density);
      const pixelHeight = Math.round(height * density);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      ctx.setTransform(density, 0, 0, density, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.translate(x, y);
      ctx.scale(scale, scale);

      drawStorm(ctx, time);
      if (images.comet) drawCometSweeps(ctx, time, images.comet);
      for (const cut of CUTS) drawCut(ctx, time, cut, startX, images);
      drawFinisher(ctx, time);
      if (images.firework) drawImpactImages(ctx, time, images.firework);
      drawRelayPortal(ctx, time, images);

      const actorOpacity = 1 - ease(clamp((time - 4190) / 460));
      const combo = time > 575 && time < 1765;
      const plunge = time > 2250 && time < 2420;
      if (combo || plunge) {
        for (let i = 4; i >= 1; i--) {
          const past = time - i * 24;
          drawWanderer(ctx, poseAt(past, startX), past, actorOpacity * (0.28 - i * 0.051), images);
        }
      }
      const pose = poseAt(time, startX);
      drawWanderer(ctx, pose, time, actorOpacity, images);
      if (images.poses) drawBladeGlint(ctx, pose, time, !!images.stances);
    },
  };
}
