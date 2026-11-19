/**
 * 첫 화면 놀이터의 그림을 만든다. `npm run art`로 실행하면 public/landing/ 아래에 SVG 이미지가 생긴다.
 *
 * - hero/*.svg: 캐릭터. 동작마다 한 장씩, 프레임을 가로로 이어 붙인 스프라이트 시트다.
 * - bg/*.svg:   배경 원경. 하늘, 산, 먼 도시, 가까운 도시, 전경.
 *
 * 무작위 값은 모두 고정된 씨앗에서 나와, 다시 실행해도 같은 그림이 나온다.
 */
import { mkdirSync, writeFileSync } from "node:fs";

const OUT = new URL("../public/landing/", import.meta.url);

// ─── 기본 도구 ────────────────────────────────────────────────────────────────

const r2 = (n) => Math.round(n * 100) / 100;
const rad = (d) => (d * Math.PI) / 180;
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, s) => [a[0] * s, a[1] * s];
const dir = (deg) => [Math.cos(rad(deg)), Math.sin(rad(deg))];
const pt = (p) => `${r2(p[0])} ${r2(p[1])}`;
const lerp = (a, b, t) => a + (b - a) * t;

/** 씨앗이 같으면 같은 수열을 내는 난수 */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 점들을 부드럽게 잇는 경로 (Catmull-Rom을 3차 베지어로) */
function smooth(points, closed = false) {
  const n = points.length;
  const at = (i) => (closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${pt(points[0])}`;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const c1 = add(p1, mul(sub(p2, p0), 1 / 6));
    const c2 = sub(p2, mul(sub(p3, p1), 1 / 6));
    d += `C${pt(c1)} ${pt(c2)} ${pt(p2)}`;
  }
  return closed ? d + "Z" : d;
}

/**
 * 한 점에서 뻗어 나가 바람이나 중력에 휘는 선. 머리카락, 리본, 허리띠 자락, 검수(劍穗)에 쓴다.
 * angle은 화면 기준 각도(0 = 앞, 90 = 아래, 180 = 뒤, 270 = 위).
 */
function flow(start, { angle, len, curve = 0, amp = 0, phase = 0, freq = 1.1, n = 8 }) {
  const pts = [start];
  let p = start;
  const seg = len / n;
  for (let i = 1; i <= n; i++) {
    const a = angle + curve * i + amp * Math.sin(phase - i * freq) * (i / n);
    p = add(p, mul(dir(a), seg));
    pts.push(p);
  }
  return pts;
}

/** 중심선을 따라 폭이 w0에서 w1로 가늘어지는 띠 */
function ribbon(center, w0, w1) {
  const n = center.length;
  const left = [], right = [];
  for (let i = 0; i < n; i++) {
    const a = center[Math.max(0, i - 1)], b = center[Math.min(n - 1, i + 1)];
    const t = sub(b, a);
    const len = Math.hypot(t[0], t[1]) || 1;
    const nrm = [-t[1] / len, t[0] / len];
    const w = lerp(w0, w1, i / (n - 1)) / 2;
    left.push(add(center[i], mul(nrm, w)));
    right.push(sub(center[i], mul(nrm, w)));
  }
  return smooth([...left, ...right.reverse()], true);
}

// ─── 캐릭터 ──────────────────────────────────────────────────────────────────
//
// 64×64 칸 하나가 프레임 하나. 발끝은 y = 58, 몸 가운데는 x = 32, 오른쪽을 본다.
// 머리가 큰 2등신 남짓의 작은 검객. 온몸이 흰색이고, 뒤쪽 부위만 아주 옅게 푸른 회색을 띤다.

const FRAME = 64;
const GROUND = 58;
const HIP = [32, 47.6];

const INK = {
  front: "#ffffff",
  back: "#dde5ee",
  hair: "#f2f6fb",
  hairBack: "#d6dfe9",
  line: "#a7b6c7",
  soft: "#c8d3df",
};

const leg = (hip, [a, k]) => {
  const knee = add(hip, mul([Math.sin(rad(a)), Math.cos(rad(a))], 5.2));
  const foot = add(knee, mul([Math.sin(rad(a - k)), Math.cos(rad(a - k))], 5.4));
  return { knee, foot, drop: foot[1] - hip[1] };
};

function drawLeg(hip, angles, color) {
  const { knee, foot } = leg(hip, angles);
  const toe = Math.sin(rad(angles[0] - angles[1])) * 0.6;
  return (
    `<path d="M${pt(hip)}L${pt(knee)}L${pt(foot)}" fill="none" stroke="${color}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<ellipse cx="${r2(foot[0] + 1.1)}" cy="${r2(foot[1] + 0.1)}" rx="2.5" ry="1.35" transform="rotate(${r2(toe * 20)} ${pt(foot)})" fill="${color}"/>`
  );
}

/** 넓은 소매가 달린 팔. angle은 어깨에서 아래를 0으로 앞쪽이 +, bend는 팔꿈치가 앞으로 굽는 각도. */
function drawArm(shoulder, [angle, bend], sleeveAngle, flutter, color) {
  const d1 = [Math.sin(rad(angle)), Math.cos(rad(angle))];
  const elbow = add(shoulder, mul(d1, 4.4));
  const d2 = [Math.sin(rad(angle + bend)), Math.cos(rad(angle + bend))];
  const wrist = add(elbow, mul(d2, 4));
  const n1 = [d1[1], -d1[0]];
  const n2 = [d2[1], -d2[0]];
  const hang = dir(sleeveAngle);
  // 소매 끝은 손목에서 바람이나 중력 쪽으로 늘어진다
  const tipA = add(add(wrist, mul(hang, 5.2 + flutter)), mul(d2, 0.6));
  const tipB = add(add(wrist, mul(hang, 3.4 + flutter * 0.6)), mul(n2, -2.2));
  const outline = [
    add(shoulder, mul(n1, 2.1)),
    add(elbow, mul(n1, 2.2)),
    add(wrist, mul(n2, 2.3)),
    tipA,
    tipB,
    add(wrist, mul(n2, -2.6)),
    add(elbow, mul(n1, -2.4)),
    add(shoulder, mul(n1, -2.1)),
  ];
  const hand = add(wrist, mul(d2, 1.6));
  return (
    `<circle cx="${r2(hand[0])}" cy="${r2(hand[1])}" r="1.3" fill="${color}"/>` +
    `<path d="${smooth(outline, true)}" fill="${color}" stroke="${INK.line}" stroke-width="0.45"/>` +
    `<path d="${smooth([add(elbow, mul(n1, -0.8)), add(wrist, mul(hang, 2.2))])}" fill="none" stroke="${INK.soft}" stroke-width="0.45" stroke-linecap="round"/>`
  );
}

/**
 * 프레임 하나. p는 자세.
 * 각도는 모두 화면 기준이고, 상체가 기울어진 만큼은 안에서 되돌려 그린다.
 */
function hero(p) {
  const legF = leg(HIP, p.legF), legB = leg(HIP, p.legB);
  // 땅에 있을 때는 더 아래로 내려간 발이 바닥에 닿도록 몸 높이를 맞춘다
  const bodyY = p.air ? (p.lift ?? 0) : GROUND - HIP[1] - Math.max(legF.drop, legB.drop);
  const hip = add(HIP, [0, bodyY]);
  const local = (a) => a - p.lean;

  const ribbons = [0, 1]
    .map((i) => {
      const c = flow([25.4, 20.6], { ...p.ribbon, angle: local(p.ribbon.angle + i * 9), len: p.ribbon.len - i * 3, phase: p.ribbon.phase + i * 1.3, freq: 1.4 });
      return `<path d="${ribbon(c, 1.5, 0.5)}" fill="${i ? INK.back : INK.front}"/>`;
    })
    .join("");

  // 높이 묶은 긴 머리. 앞 가닥과 그보다 짧고 어두운 뒤 가닥을 겹쳐 숱을 만든다.
  const tail = flow([25.2, 21.2], { ...p.hair, angle: local(p.hair.angle) });
  const tail2 = flow([25.8, 21.8], { ...p.hair, angle: local(p.hair.angle + 8), len: p.hair.len * 0.84, phase: p.hair.phase + 0.9 });
  const strand = (offset) =>
    `<path d="${smooth(tail.slice(1, -2).map((q, i) => add(q, [0, offset * (1 - i / 8)])))}" fill="none" stroke="${INK.soft}" stroke-width="0.4" stroke-linecap="round"/>`;
  const hairBack =
    `<path d="${ribbon(tail2, 6, 0.6)}" fill="${INK.hairBack}"/>` +
    `<path d="${ribbon(tail, 7.4, 0.8)}" fill="${INK.hair}" stroke="${INK.soft}" stroke-width="0.4"/>` +
    strand(-1.2) + strand(1);

  const sashTail = flow([27.4, 43.6], { ...p.sash, angle: local(p.sash.angle) });
  const sashTail2 = flow([27.6, 44.2], { ...p.sash, angle: local(p.sash.angle + 10), len: p.sash.len * 0.8, phase: p.sash.phase + 1.1 });

  // 등에 멘 검. 손잡이가 머리 뒤로 비스듬히 솟는다.
  const pommel = [20.4, 29.6], guard = [24.8, 34.8];
  const sd = mul(sub(guard, pommel), 1 / Math.hypot(...sub(guard, pommel)));
  const sn = [-sd[1], sd[0]];
  // 검수(劍穗): 손잡이 끝에 매단 술. 매듭 아래로 가는 실 몇 가닥이 흩날린다.
  const cord = flow(add(pommel, [-0.4, 0.6]), { ...p.tassel, angle: local(p.tassel.angle), len: 3.2, n: 3 });
  const knot = cord[cord.length - 1];
  const threads = [-14, 0, 14]
    .map((spread, i) => {
      const c = flow(knot, { ...p.tassel, angle: local(p.tassel.angle + spread), len: 4.6 - Math.abs(spread) * 0.04, phase: p.tassel.phase + i * 0.7, n: 4 });
      return `<path d="${smooth(c)}" fill="none" stroke="${INK.back}" stroke-width="0.55" stroke-linecap="round"/>`;
    })
    .join("");
  const sword =
    `<path d="M${pt(add(guard, mul(sd, 0.6)))}L${pt(add(guard, mul(sd, 16)))}" stroke="${INK.back}" stroke-width="2.6" stroke-linecap="round"/>` +
    `<path d="${smooth(cord)}" fill="none" stroke="${INK.back}" stroke-width="0.5"/>` +
    `<circle cx="${r2(knot[0])}" cy="${r2(knot[1])}" r="0.75" fill="${INK.back}"/>` +
    threads +
    `<path d="M${pt(pommel)}L${pt(guard)}" stroke="${INK.front}" stroke-width="2" stroke-linecap="round"/>` +
    [0.3, 0.55, 0.8].map((t) => {
      const c = add(pommel, mul(sub(guard, pommel), t));
      return `<path d="M${pt(add(c, mul(sn, 1)))}L${pt(add(c, mul(sn, -1)))}" stroke="${INK.soft}" stroke-width="0.4"/>`;
    }).join("") +
    `<path d="M${pt(add(guard, mul(sn, 2.9)))}L${pt(add(guard, mul(sn, -2.9)))}" stroke="${INK.front}" stroke-width="1.5" stroke-linecap="round"/>` +
    `<circle cx="${pommel[0]}" cy="${pommel[1]}" r="1.25" fill="${INK.front}"/>`;

  const { sway = 0, flare = 0 } = p.hem;
  const robe = smooth(
    [
      [29.4, 36], [26.6, 38.4], [27.2, 44], [24.4 + sway - flare, 53.6],
      [32 + sway, 54.3], [39.8 + sway + flare * 0.6, 53.6], [37, 44], [37.4, 38.4], [34.8, 36],
    ],
    true,
  );
  const robeLines =
    `<path d="M30.2 36.4L35 42.2M35.2 36.4L33.4 39.4" stroke="${INK.line}" stroke-width="0.55" stroke-linecap="round"/>` +
    `<path d="M35.6 45.4Q${r2(36.2 + sway * 0.5)} 49.5 ${r2(36.6 + sway)} 53.6" fill="none" stroke="${INK.line}" stroke-width="0.5"/>` +
    `<path d="M30 46Q${r2(29.4 + sway * 0.5)} 50 ${r2(28.6 + sway - flare * 0.5)} 53.2" fill="none" stroke="${INK.soft}" stroke-width="0.45"/>`;
  const sash =
    `<path d="M27.1 42.4Q32 43.4 37.1 42.4L37.1 45Q32 46 27.1 45Z" fill="${INK.front}" stroke="${INK.line}" stroke-width="0.45"/>` +
    `<path d="M36.6 43.4l1.6 0.4l-0.5 1.6z" fill="${INK.front}" stroke="${INK.line}" stroke-width="0.35"/>`;

  // 머리. 얼굴은 비워 두고, 머리카락이 뒤통수와 이마를 덮는다.
  const head = [33.4, 27.4];
  const R = 9.7;
  const on = (deg, r = R) => add([33.3, 27.1], mul(dir(deg), r));
  const hairCap = smooth(
    [
      on(-16), on(-50), on(-90), on(-130), on(-170), on(150), on(126, 9.2),
      // 귀 뒤로 내려오는 머리선과, 이마 위에서 끝나는 앞머리
      [29.6, 33.6], [30.2, 30], [31.2, 26.4], [33.4, 26.6], [35, 23.8], [37.2, 26], [38.8, 23.4], [40.9, 25.4],
    ],
    true,
  );
  const sidelock = flow([31.2, 27.6], { angle: local(p.sidelock ?? 96), len: 11, curve: 1.5, amp: 4, phase: p.hair.phase, n: 6 });
  const headSvg =
    `<circle cx="${head[0]}" cy="${head[1]}" r="9.2" fill="${INK.front}" stroke="${INK.soft}" stroke-width="0.45"/>` +
    `<path d="${hairCap}" fill="${INK.hair}" stroke="${INK.line}" stroke-width="0.45"/>` +
    `<path d="M26.2 22.8Q31 19.4 37.6 20.2M27.4 27.4Q28.6 23.6 32.2 22.4" fill="none" stroke="${INK.soft}" stroke-width="0.45" stroke-linecap="round"/>` +
    `<path d="${ribbon(sidelock, 2.4, 0.5)}" fill="${INK.hair}"/>` +
    `<ellipse cx="25.4" cy="20.4" rx="2.6" ry="2.3" fill="${INK.hair}"/>` +
    `<rect x="23.7" y="19.3" width="3.4" height="2.2" rx="0.8" transform="rotate(-38 25.4 20.4)" fill="${INK.front}" stroke="${INK.line}" stroke-width="0.4"/>`;

  const upper = (inner) =>
    `<g transform="translate(0 ${r2(bodyY)}) rotate(${r2(p.lean)} ${pt(HIP)})">${inner}</g>`;

  const body =
    upper(ribbons + hairBack + drawArm([29.4, 38.4], p.armB, local(p.sleeve), p.flutter ?? 0, INK.back)) +
    drawLeg(add(hip, [-1.4, 0]), p.legB, INK.back) +
    upper(
      `<path d="${ribbon(sashTail2, 1.8, 0.6)}" fill="${INK.back}"/>` +
        `<path d="${ribbon(sashTail, 2.2, 0.7)}" fill="${INK.front}"/>` +
        sword,
    ) +
    (p.legOver ? "" : drawLeg(add(hip, [1.4, 0]), p.legF, INK.front)) +
    upper(`<path d="${robe}" fill="${INK.front}" stroke="${INK.soft}" stroke-width="0.5"/>` + robeLines + sash + headSvg) +
    // 무릎을 높이 당길 때는 다리가 도포 앞트임 밖으로 나온다
    (p.legOver ? drawLeg(add(hip, [1.4, 0]), p.legF, INK.front) : "") +
    upper(drawArm([35, 38.6], p.armF, local(p.sleeve), p.flutter ?? 0, INK.front));

  const s = p.squash ?? 0;
  return s
    ? `<g transform="translate(32 ${GROUND}) scale(${r2(1 + s * 0.6)} ${r2(1 - s)}) translate(-32 -${GROUND})">${body}</g>`
    : body;
}

/** 동작 하나를 가로로 이어 붙인 스프라이트 시트 */
function sheet(frames) {
  const w = FRAME * frames.length;
  const glow =
    `<filter id="glow" filterUnits="userSpaceOnUse" x="0" y="0" width="${FRAME}" height="${FRAME}">` +
    `<feGaussianBlur in="SourceAlpha" stdDeviation="3.2" result="wide"/>` +
    `<feFlood flood-color="#bfe3ff" flood-opacity="0.32"/><feComposite in2="wide" operator="in" result="halo"/>` +
    `<feGaussianBlur in="SourceAlpha" stdDeviation="0.9" result="near"/>` +
    `<feFlood flood-color="#e6f4ff" flood-opacity="0.7"/><feComposite in2="near" operator="in" result="rim"/>` +
    `<feMerge><feMergeNode in="halo"/><feMergeNode in="rim"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
  const body = frames
    .map((f, i) => `<g transform="translate(${i * FRAME} 0)"><g filter="url(#glow)">${f}</g></g>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${FRAME}" viewBox="0 0 ${w} ${FRAME}"><defs>${glow}</defs>${body}</svg>`;
}

const TAU = Math.PI * 2;
const range = (n) => Array.from({ length: n }, (_, i) => i);

/** 동작별 자세. 캐릭터의 움직임은 여기서 정한다. */
const ANIMATIONS = {
  // 숨 쉬듯 아주 조금 오르내리고, 머리카락과 띠가 바람에 흔들린다
  idle: range(8).map((i) => {
    const t = (i / 8) * TAU;
    return hero({
      lean: 1.5 + Math.sin(t) * 0.6,
      legF: [7, 3], legB: [-6, 2],
      armF: [9 + Math.sin(t) * 2, 18], armB: [-10, 8],
      sleeve: 96, flutter: Math.sin(t) * 0.4,
      hair: { angle: 138, len: 25, curve: -5.5, amp: 5, phase: t, n: 8 },
      ribbon: { angle: 160, len: 16, curve: -9, amp: 10, phase: t + 1 },
      sash: { angle: 112, len: 10, curve: -3, amp: 8, phase: t + 2, n: 6 },
      tassel: { angle: 96, len: 7, curve: 0, amp: 10, phase: t + 0.5, n: 5 },
      hem: { sway: Math.sin(t) * 0.35, flare: 0 },
      sidelock: 94 + Math.sin(t) * 3,
    });
  }),

  // 몸을 앞으로 숙이고 팔을 뒤로 흘리는 경공(輕功)의 달리기
  run: range(8).map((i) => {
    const t = (i / 8) * TAU;
    const swing = 40;
    return hero({
      lean: 15,
      legF: [swing * Math.sin(t), 14 + 52 * Math.max(0, Math.cos(t))],
      legB: [-swing * Math.sin(t), 14 + 52 * Math.max(0, -Math.cos(t))],
      armF: [-72 + Math.sin(t) * 6, 12], armB: [-84 - Math.sin(t) * 6, 10],
      sleeve: 186, flutter: 1 + Math.sin(t * 2) * 0.8,
      hair: { angle: 178, len: 26, curve: 1.2, amp: 11, phase: t * 2, n: 8 },
      ribbon: { angle: 184, len: 17, curve: 1.5, amp: 18, phase: t * 2 + 1 },
      sash: { angle: 176, len: 11, curve: 1, amp: 14, phase: t * 2 + 2, n: 6 },
      tassel: { angle: 168, len: 7, curve: 2, amp: 14, phase: t * 2 + 0.5, n: 5 },
      hem: { sway: -1.6, flare: 1.4 + Math.sin(t * 2) * 0.5 },
      sidelock: 140,
    });
  }),

  // 뛰어오르는 동안. 무릎을 당기고, 옷자락과 머리카락은 아래로 끌린다.
  jump: range(3).map((i) =>
    hero({
      air: true, legOver: true, lift: -0.6, lean: 8 - i * 2, squash: -0.05 + i * 0.02,
      legF: [66 + i * 6, 104 + i * 4], legB: [-8, 40 + i * 6],
      armF: [-30 - i * 8, 30], armB: [-62 - i * 8, 10],
      sleeve: 112, flutter: 1.2,
      hair: { angle: 118 - i * 4, len: 25, curve: -1, amp: 5, phase: i * 1.2, n: 8 },
      ribbon: { angle: 116, len: 17, curve: -1, amp: 9, phase: i * 1.3 + 1 },
      sash: { angle: 108, len: 11, curve: 0, amp: 6, phase: i + 2, n: 6 },
      tassel: { angle: 100, len: 7, curve: 0, amp: 6, phase: i, n: 5 },
      hem: { sway: -0.8, flare: 0.8 },
      sidelock: 104,
    }),
  ),

  // 내려오는 동안. 팔을 펼쳐 깃털처럼 내려앉고, 옷자락과 머리카락이 위로 날린다.
  fall: range(3).map((i) => {
    const t = (i / 3) * TAU;
    return hero({
      air: true, lift: 0, lean: 4,
      legF: [16, 22], legB: [-14, 30],
      armF: [74 + Math.sin(t) * 4, 14], armB: [-96 - Math.sin(t) * 4, -8],
      sleeve: 262, flutter: 1.6 + Math.sin(t) * 0.6,
      hair: { angle: 196, len: 25, curve: 2.4, amp: 8, phase: t, n: 8 },
      ribbon: { angle: 206, len: 17, curve: 2.5, amp: 14, phase: t + 1 },
      sash: { angle: 222, len: 11, curve: 1.5, amp: 10, phase: t + 2, n: 6 },
      tassel: { angle: 232, len: 7, curve: 1, amp: 10, phase: t + 0.5, n: 5 },
      hem: { sway: 0, flare: 2.6 + Math.sin(t) * 0.5 },
      sidelock: 205,
    });
  }),

  // 내려앉는 순간. 무릎을 굽혀 충격을 받고, 날리던 것들이 가라앉는다.
  land: range(3).map((i) =>
    hero({
      lean: 10 - i * 3.5, squash: [0.14, 0.06, 0.01][i],
      legF: [36 - i * 12, 82 - i * 30], legB: [-24 + i * 7, 66 - i * 24],
      armF: [34 - i * 10, 20], armB: [-40 + i * 10, 10],
      sleeve: 140 - i * 16, flutter: 1 - i * 0.3,
      hair: { angle: 172 - i * 14, len: 25, curve: -5 - i * 1.5, amp: 6, phase: i, n: 8 },
      ribbon: { angle: 178 - i * 14, len: 16, curve: -5, amp: 10, phase: i + 1 },
      sash: { angle: 170 - i * 20, len: 10, curve: -2, amp: 8, phase: i + 2, n: 6 },
      tassel: { angle: 150 - i * 18, len: 7, curve: 0, amp: 8, phase: i, n: 5 },
      hem: { sway: 0.4, flare: 1.6 - i * 0.6 },
      sidelock: 130 - i * 12,
    }),
  ),
};

mkdirSync(new URL("hero/", OUT), { recursive: true });
for (const [name, frames] of Object.entries(ANIMATIONS)) {
  writeFileSync(new URL(`hero/${name}.svg`, OUT), sheet(frames));
}

// 확인용: 프레임을 크게 늘어놓은 페이지. 그림을 고칠 때만 쓰고 배포하지 않는다.
if (process.argv.includes("--preview")) {
  const rows = Object.entries(ANIMATIONS)
    .map(([name, frames]) => `<h2>${name}</h2><img src="hero/${name}.svg" style="height:${FRAME * 2.6}px;width:${FRAME * 2.6 * frames.length}px;image-rendering:auto">`)
    .join("");
  writeFileSync(new URL("_preview.html", OUT), `<!doctype html><meta charset="utf-8"><body style="background:#0b0f17;color:#8c867c;font:14px sans-serif;margin:16px">${rows}</body>`);
}

console.log("hero:", Object.entries(ANIMATIONS).map(([k, v]) => `${k}×${v.length}`).join(" "));

// ─── 배경 ────────────────────────────────────────────────────────────────────
//
// 맵과 같은 좌표(2000×1133)로 그린다. 놀이터는 카메라가 바닥에 있을 때 각 층이 이 좌표 그대로
// 보이도록 맞추고, 카메라가 움직이면 먼 층일수록 덜 움직인다. 전경만 맵보다 넓게 그린다.

const W = 2000, H = 1133;
const svg = (viewBox, body, defs = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${viewBox.split(" ")[2]}" height="${viewBox.split(" ")[3]}" preserveAspectRatio="none"><defs>${defs}</defs>${body}</svg>`;
const linear = (id, stops, vertical = true) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${vertical ? 0 : 1}" y2="${vertical ? 1 : 0}">${stops
    .map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`)
    .join("")}</linearGradient>`;
const radial = (id, stops) =>
  `<radialGradient id="${id}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("")}</radialGradient>`;

const NEON = ["#79d8ea", "#79d8ea", "#ec9a3a", "#d62839", "#8b6cff"];

/** 하늘: 별과 달. 거의 움직이지 않는다. */
function sky() {
  const rand = rng(3);
  let stars = "";
  for (let i = 0; i < 170; i++) {
    const x = rand() * W, y = 180 + rand() * 820, r = rand() < 0.08 ? 1.6 : 0.5 + rand() * 0.7;
    stars += `<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(r)}" fill="#dfe8f5" opacity="${r2(0.15 + rand() * 0.55)}"/>`;
  }
  const mx = 1180, my = 760, mr = 64;
  // 달 앞을 흘러가는 옅은 먹구름. 번지게 흐려 붓으로 쓴 듯이.
  const clouds = [0, 1, 2]
    .map((i) => {
      const y = my - 18 + i * 30 + rand() * 10, x = mx - 120 + rand() * 120, w = 260 + rand() * 220;
      return `<ellipse cx="${r2(x)}" cy="${r2(y)}" rx="${r2(w / 2)}" ry="${r2(5 + rand() * 5)}" fill="#0a0e1c" opacity="${r2(0.45 + rand() * 0.25)}"/>`;
    })
    .join("");
  return svg(
    `0 0 ${W} ${H}`,
    stars +
      `<circle cx="${mx}" cy="${my}" r="${mr * 5}" fill="url(#halo)"/>` +
      `<circle cx="${mx}" cy="${my}" r="${mr}" fill="url(#moon)"/>` +
      `<circle cx="${mx - 18}" cy="${my - 14}" r="13" fill="#cfc8b8" opacity="0.35"/>` +
      `<circle cx="${mx + 22}" cy="${my + 18}" r="8" fill="#cfc8b8" opacity="0.3"/>` +
      `<circle cx="${mx + 8}" cy="${my - 30}" r="5" fill="#cfc8b8" opacity="0.28"/>` +
      `<g filter="url(#cloudBlur)">${clouds}</g>`,
    `<filter id="cloudBlur" x="-20%" y="-300%" width="140%" height="700%"><feGaussianBlur stdDeviation="5"/></filter>` +
      radial("halo", [[0, "#9cc4e8", 0.22], [0.35, "#6f8fc0", 0.08], [1, "#6f8fc0", 0]]) +
      radial("moon", [[0, "#f6f1e4"], [0.85, "#e6dfcf"], [1, "#cfc6b2"]]),
  );
}

/** 계림처럼 솟은 바위 봉우리. 꼭대기에 소나무와 작은 정자가 있다. */
function peak(x, top, w, base, fill, rand, extras) {
  const h = base - top;
  let d = `M${r2(x - w * 0.62)} ${base}`;
  d += `C${r2(x - w * 0.46)} ${r2(top + h * 0.55)} ${r2(x - w * 0.56)} ${r2(top + h * 0.18)} ${r2(x - w * 0.3)} ${r2(top + 10)}`;
  d += `Q${r2(x - w * 0.05)} ${r2(top - 8)} ${r2(x + w * 0.28)} ${r2(top + 12)}`;
  d += `C${r2(x + w * 0.52)} ${r2(top + h * 0.2)} ${r2(x + w * 0.42)} ${r2(top + h * 0.55)} ${r2(x + w * 0.6)} ${base}Z`;
  let out = `<path d="${d}" fill="${fill}"/>`;
  // 바위 결: 꼭대기 아래로 짧게 패인 주름 몇 줄
  for (let i = 0; i < 3; i++) {
    const sx = x + (rand() - 0.5) * w * 0.5;
    out += `<path d="M${r2(sx)} ${r2(top + 16 + rand() * 24)}q${r2((rand() - 0.5) * 10)} ${r2(h * 0.05)} ${r2((rand() - 0.5) * 6)} ${r2(h * 0.11)}" fill="none" stroke="#000" stroke-opacity="0.12" stroke-width="2" stroke-linecap="round"/>`;
  }
  if (extras) {
    // 소나무: 비스듬한 줄기와 납작한 잎 덩어리
    const px = x - w * 0.18 + rand() * w * 0.2, py = top + 4;
    out += `<path d="M${r2(px)} ${r2(py)}l${r2(-6 - rand() * 6)} -16" stroke="${fill}" stroke-width="2.4"/>`;
    out += `<ellipse cx="${r2(px - 10)}" cy="${r2(py - 18)}" rx="13" ry="4" fill="${fill}"/><ellipse cx="${r2(px - 4)}" cy="${r2(py - 24)}" rx="9" ry="3.2" fill="${fill}"/>`;
    if (rand() < 0.5) {
      // 정자 하나와, 그 안에서 새어 나오는 등불
      const gx = x + w * 0.1, gy = top + 4;
      out += `<path d="M${r2(gx - 14)} ${r2(gy - 14)}q14 -12 28 0l-4 2h-20z" fill="${fill}"/><rect x="${r2(gx - 9)}" y="${r2(gy - 13)}" width="18" height="11" fill="${fill}"/>`;
      out += `<rect x="${r2(gx - 3)}" y="${r2(gy - 10)}" width="6" height="6" fill="#ec9a3a" opacity="0.55"/>`;
    }
  }
  return out;
}

/** 먼 산. 안개에 반쯤 잠긴 봉우리 두 겹. */
function mountains() {
  const rand = rng(11);
  let far = "", near = "";
  for (let i = 0; i < 22; i++) {
    const x = (i / 22) * W + rand() * 80, w = 90 + rand() * 120, top = 640 + rand() * 170;
    far += peak(x, top, w, H, "url(#farRock)", rand, false);
  }
  for (let i = 0; i < 14; i++) {
    const x = (i / 14) * W + rand() * 120, w = 110 + rand() * 140, top = 740 + rand() * 170;
    near += peak(x, top, w, H, "url(#nearRock)", rand, true);
  }
  return svg(
    `0 0 ${W} ${H}`,
    far +
      `<rect x="0" y="820" width="${W}" height="${H - 820}" fill="url(#mist)"/>` +
      near +
      `<rect x="0" y="930" width="${W}" height="${H - 930}" fill="url(#mist2)"/>`,
    linear("farRock", [[0, "#2b3754"], [0.5, "#1c2540"], [1, "#161d33"]]) +
      linear("nearRock", [[0, "#1d2740"], [0.6, "#121a2e"], [1, "#0e1426"]]) +
      linear("mist", [[0, "#3a4a72", 0], [0.5, "#33416a", 0.35], [1, "#1a2240", 0.6]]) +
      linear("mist2", [[0, "#2a365a", 0], [0.6, "#202a4a", 0.55], [1, "#151c34", 0.85]]),
  );
}

/** 층층이 처마가 올라가는 탑. 미래의 마천루 위에 전각 지붕을 얹은 모양. */
function tower(x, base, w, top, fill, rand, { neon = 0.5, glow = true, tiers = 0 } = {}) {
  let out = "";
  const bodyTop = top + (tiers ? 0 : 0);
  // 몸체: 아래가 조금 넓은 마천루
  out += `<path d="M${r2(x - w / 2)} ${base}L${r2(x - w * 0.44)} ${r2(bodyTop)}L${r2(x + w * 0.44)} ${r2(bodyTop)}L${r2(x + w / 2)} ${base}Z" fill="${fill}"/>`;
  // 처마 층: 위로 갈수록 좁아지고 끝이 들린다
  let y = bodyTop;
  let ew = w * 1.25;
  const n = tiers || 2 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const lift = 7 + ew * 0.04, roofH = 10 + ew * 0.06;
    out += `<path d="M${r2(x - ew / 2 - 8)} ${r2(y - lift)}Q${r2(x - ew / 2)} ${r2(y)} ${r2(x - ew / 2 + 10)} ${r2(y + 2)}L${r2(x + ew / 2 - 10)} ${r2(y + 2)}Q${r2(x + ew / 2)} ${r2(y)} ${r2(x + ew / 2 + 8)} ${r2(y - lift)}L${r2(x + ew * 0.3)} ${r2(y - roofH)}L${r2(x - ew * 0.3)} ${r2(y - roofH)}Z" fill="${fill}"/>`;
    const bh = 18 + rand() * 22;
    const bw = ew * 0.55;
    out += `<rect x="${r2(x - bw / 2)}" y="${r2(y - roofH - bh)}" width="${r2(bw)}" height="${r2(bh)}" fill="${fill}"/>`;
    if (glow && rand() < 0.8) {
      out += `<rect x="${r2(x - bw / 2 + 3)}" y="${r2(y - roofH - bh * 0.6)}" width="${r2(bw - 6)}" height="2" fill="#ec9a3a" opacity="${r2(0.25 + rand() * 0.35)}"/>`;
    }
    y -= roofH + bh;
    ew *= 0.72;
  }
  // 첨탑과 꼭대기의 붉은 표시등
  const spire = 20 + rand() * 50;
  out += `<path d="M${r2(x)} ${r2(y)}L${r2(x)} ${r2(y - spire)}" stroke="${fill}" stroke-width="2"/>`;
  out += `<circle cx="${r2(x)}" cy="${r2(y - spire)}" r="2.4" fill="#d62839" opacity="0.9"/><circle cx="${r2(x)}" cy="${r2(y - spire)}" r="9" fill="url(#redGlow)"/>`;
  // 창: 대부분 꺼져 있고 일부만 켜져 있다
  if (glow) {
    for (let wy = bodyTop + 14; wy < base - 10; wy += 12 + rand() * 6) {
      for (let wx = x - w * 0.38; wx < x + w * 0.38 - 4; wx += 7 + rand() * 4) {
        if (rand() < 0.16) {
          const c = rand() < 0.6 ? "#ffcf8a" : "#8fe3f0";
          out += `<rect x="${r2(wx)}" y="${r2(wy)}" width="3" height="4" fill="${c}" opacity="${r2(0.25 + rand() * 0.5)}"/>`;
        }
      }
    }
    // 세로 네온 간판
    if (rand() < neon) {
      const c = NEON[Math.floor(rand() * NEON.length)];
      const sx = x + (rand() < 0.5 ? -1 : 1) * w * 0.3, sy = bodyTop + 30 + rand() * 60, sh = 40 + rand() * 50;
      out += `<rect x="${r2(sx - 3)}" y="${r2(sy)}" width="6" height="${r2(sh)}" fill="${c}" opacity="0.75"/>`;
      out += `<rect x="${r2(sx - 10)}" y="${r2(sy - 8)}" width="20" height="${r2(sh + 16)}" fill="${c}" opacity="0.12"/>`;
    }
  }
  return out;
}

/** 홀로그램 고리: 탑 허리를 감싸는 빛의 띠 */
const ring = (x, y, rx, color) =>
  `<ellipse cx="${r2(x)}" cy="${r2(y)}" rx="${r2(rx)}" ry="${r2(rx * 0.16)}" fill="none" stroke="${color}" stroke-width="1.6" opacity="0.5"/>` +
  `<ellipse cx="${r2(x)}" cy="${r2(y)}" rx="${r2(rx)}" ry="${r2(rx * 0.16)}" fill="none" stroke="${color}" stroke-width="6" opacity="0.08"/>`;

/** 먼 도시: 안개 너머의 탑들 */
function cityFar() {
  const rand = rng(23);
  let body = "";
  for (let i = 0; i < 22; i++) {
    const x = (i / 22) * W + rand() * 60, w = 30 + rand() * 44, top = 790 + rand() * 170;
    body += tower(x, H, w, top, "url(#farTower)", rand, { neon: 0.45 });
    if (rand() < 0.18) body += ring(x, top + 60 + rand() * 80, w * 1.1, "#79d8ea");
  }
  return svg(
    `0 0 ${W} ${H}`,
    body + `<rect x="0" y="760" width="${W}" height="${H - 760}" fill="url(#farFog)"/>`,
    linear("farTower", [[0, "#1a2340"], [1, "#121a30"]]) +
      linear("farFog", [[0, "#26315a", 0], [0.55, "#1f2a4c", 0.5], [1, "#151d36", 0.92]]) +
      radial("redGlow", [[0, "#d62839", 0.5], [1, "#d62839", 0]]),
  );
}

/** 가까운 도시: 더 크고 어두운 탑과, 그 사이를 잇는 다리와 등불 줄 */
function cityNear() {
  const rand = rng(41);
  let body = "";
  const spots = [];
  for (let i = 0; i < 12; i++) {
    const x = (i / 12) * W + rand() * 110, w = 56 + rand() * 64, top = 680 + rand() * 220;
    spots.push({ x, w, top });
    body += tower(x, H, w, top, "url(#nearTower)", rand, { neon: 0.6, tiers: 2 + Math.floor(rand() * 2) });
  }
  // 이웃한 탑 사이에 걸린 아치 다리와 등불 줄
  for (let i = 0; i < spots.length - 1; i++) {
    const a = spots[i], b = spots[i + 1];
    const y = Math.max(a.top, b.top) + 60 + rand() * 120;
    const x1 = a.x + a.w * 0.45, x2 = b.x - b.w * 0.45;
    if (x2 - x1 < 30) continue;
    if (rand() < 0.45) {
      body += `<path d="M${r2(x1)} ${r2(y)}Q${r2((x1 + x2) / 2)} ${r2(y - 26)} ${r2(x2)} ${r2(y)}l0 6Q${r2((x1 + x2) / 2)} ${r2(y - 18)} ${r2(x1)} ${r2(y + 6)}z" fill="url(#nearTower)"/>`;
    } else {
      const sag = 20 + rand() * 26;
      body += `<path d="M${r2(x1)} ${r2(y)}Q${r2((x1 + x2) / 2)} ${r2(y + sag * 2)} ${r2(x2)} ${r2(y)}" fill="none" stroke="#0b1020" stroke-width="1.4"/>`;
      const count = Math.floor((x2 - x1) / 22);
      for (let k = 1; k < count; k++) {
        const t = k / count;
        const lx = lerp(x1, x2, t), ly = y + sag * 2 * 2 * t * (1 - t) + 6;
        const c = rand() < 0.75 ? "#e0473f" : "#ec9a3a";
        body += `<circle cx="${r2(lx)}" cy="${r2(ly)}" r="3.4" fill="${c}" opacity="0.85"/><circle cx="${r2(lx)}" cy="${r2(ly)}" r="11" fill="url(#lanternGlow)"/>`;
      }
    }
  }
  return svg(
    `0 0 ${W} ${H}`,
    body + `<rect x="0" y="820" width="${W}" height="${H - 820}" fill="url(#nearFog)"/>`,
    linear("nearTower", [[0, "#111830"], [1, "#0b1122"]]) +
      linear("nearFog", [[0, "#1c2648", 0], [0.6, "#161f3c", 0.55], [1, "#10172c", 0.9]]) +
      radial("redGlow", [[0, "#d62839", 0.5], [1, "#d62839", 0]]) +
      radial("lanternGlow", [[0, "#ff6a4a", 0.35], [1, "#ff6a4a", 0]]),
  );
}

/** 전경: 화면 가장자리를 스치는 검은 실루엣. 카메라보다 빨리 움직여 깊이를 만든다. */
const FG = { x: -500, y: -560, w: 3000, h: 1800 };
function foreground() {
  const rand = rng(59);
  const ink = "#020307";
  let top = "", bottom = "";
  // 위: 처진 전선과 매달린 등, 늘어진 깃발
  for (let i = 0; i < 7; i++) {
    const x1 = FG.x + i * 430 + rand() * 80, x2 = x1 + 360 + rand() * 160;
    const y = -540 + rand() * 70, sag = 40 + rand() * 50;
    top += `<path d="M${r2(x1)} ${r2(y)}Q${r2((x1 + x2) / 2)} ${r2(y + sag * 2)} ${r2(x2)} ${r2(y)}" fill="none" stroke="${ink}" stroke-width="5"/>`;
    for (let k = 1; k < 4; k++) {
      const t = k / 4 + (rand() - 0.5) * 0.08;
      const lx = lerp(x1, x2, t), ly = y + sag * 2 * 2 * t * (1 - t);
      const len = 18 + rand() * 30;
      top += `<path d="M${r2(lx)} ${r2(ly)}l0 ${r2(len)}" stroke="${ink}" stroke-width="2.5"/>`;
      if (rand() < 0.35) {
        top += `<ellipse cx="${r2(lx)}" cy="${r2(ly + len + 16)}" rx="8" ry="11" fill="${ink}"/>`;
        top += `<ellipse cx="${r2(lx)}" cy="${r2(ly + len + 16)}" rx="4.5" ry="6.5" fill="#e0473f" opacity="0.45"/>`;
        top += `<circle cx="${r2(lx)}" cy="${r2(ly + len + 16)}" r="26" fill="url(#fgGlow)"/>`;
      } else {
        top += `<path d="M${r2(lx - 10)} ${r2(ly + len)}h20l-2 ${r2(80 + rand() * 60)}l-8 -10l-8 10z" fill="${ink}"/>`;
      }
    }
  }
  // 아래: 아주 가까운 지붕 끝, 대나무, 석등
  for (let i = 0; i < 9; i++) {
    const x = FG.x + i * 340 + rand() * 120;
    const kind = rand();
    if (kind < 0.4) {
      // 대나무 몇 줄기와 잎
      for (let s = 0; s < 3; s++) {
        const sx = x + s * 16 + rand() * 8, sh = 160 + rand() * 160;
        bottom += `<path d="M${r2(sx)} 1200l${r2((rand() - 0.5) * 20)} -${r2(sh)}" stroke="${ink}" stroke-width="${r2(6 + rand() * 3)}"/>`;
        for (let l = 0; l < 4; l++) {
          const ly = 1200 - sh * (0.4 + rand() * 0.6), dirx = rand() < 0.5 ? -1 : 1;
          bottom += `<path d="M${r2(sx)} ${r2(ly)}q${r2(dirx * 20)} -8 ${r2(dirx * 44)} 4q${r2(-dirx * 22)} 2 ${r2(-dirx * 44)} -4z" fill="${ink}"/>`;
        }
      }
    } else if (kind < 0.7) {
      // 바로 앞 건물의 기와 지붕 끝
      const w = 260 + rand() * 160, y = 1130 + rand() * 40;
      bottom += `<path d="M${r2(x - 30)} ${r2(y - 26)}Q${r2(x)} ${r2(y)} ${r2(x + 30)} ${r2(y + 4)}L${r2(x + w)} ${r2(y + 4)}L${r2(x + w)} 1220L${r2(x - 10)} 1220Z" fill="${ink}"/>`;
      for (let t = x + 20; t < x + w; t += 14) bottom += `<path d="M${r2(t)} ${r2(y + 4)}l0 12" stroke="#0a0d16" stroke-width="2"/>`;
    } else {
      // 석등
      bottom += `<path d="M${r2(x)} 1220l6 -70h-14l-10 -8h50l-10 8h-14l6 70z" fill="${ink}"/>`;
      bottom += `<rect x="${r2(x + 4)}" y="1120" width="16" height="22" fill="${ink}"/><path d="M${r2(x - 8)} 1120l20 -22l20 22z" fill="${ink}"/>`;
      bottom += `<rect x="${r2(x + 8)}" y="1124" width="8" height="12" fill="#ec9a3a" opacity="0.6"/><circle cx="${r2(x + 12)}" cy="1130" r="40" fill="url(#fgAmber)"/>`;
    }
  }
  return svg(
    `${FG.x} ${FG.y} ${FG.w} ${FG.h}`,
    `<g filter="url(#soft)">${top}${bottom}</g>`,
    `<filter id="soft" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="2.2"/></filter>` +
      radial("fgGlow", [[0, "#ff5a3c", 0.3], [1, "#ff5a3c", 0]]) +
      radial("fgAmber", [[0, "#ec9a3a", 0.3], [1, "#ec9a3a", 0]]),
  );
}

mkdirSync(new URL("bg/", OUT), { recursive: true });
const BACKGROUNDS = { sky, mountains, "city-far": cityFar, "city-near": cityNear, foreground };
for (const [name, draw] of Object.entries(BACKGROUNDS)) writeFileSync(new URL(`bg/${name}.svg`, OUT), draw());
console.log("bg:", Object.keys(BACKGROUNDS).join(" "));

if (process.argv.includes("--preview")) {
  const layers = ["sky", "mountains", "city-far", "city-near"]
    .map((n) => `<img src="bg/${n}.svg" style="position:absolute;inset:0;width:100%;height:100%">`)
    .join("");
  writeFileSync(
    new URL("_preview-bg.html", OUT),
    `<!doctype html><meta charset="utf-8"><body style="margin:0;background:linear-gradient(#04050a,#0b1022 60%,#161c38)"><div style="position:relative;width:100vw;aspect-ratio:${W}/${H}">${layers}</div><div style="position:relative;width:100vw;aspect-ratio:${FG.w}/${FG.h};background:#3a4560"><img src="bg/foreground.svg" style="width:100%"></div></body>`,
  );
}
