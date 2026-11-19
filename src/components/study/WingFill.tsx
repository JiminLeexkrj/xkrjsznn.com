// 프로젝트 목록 마지막 줄의 빈칸을 채우는 펼친 날개 한 쌍. 깃털은 아래 규칙으로 계산해 그린다.
// 윗선은 어깨에서 위로 휘어 올라가는 뼈대이고, 깃털은 그 뼈대에 매달려 아래로 늘어진다.

const CENTER = 0;
const SHOULDER_Y = 0;

type Point = [number, number];

/** 어깨에서 날개 끝까지 이어지는 뼈대. 2차 베지어 곡선 위의 한 점. */
function arm(side: 1 | -1, t: number): Point {
  const s: Point = [CENTER + side * 14, SHOULDER_Y];
  const c: Point = [CENTER + side * 70, -86];
  const e: Point = [CENTER + side * 236, -92];
  const u = 1 - t;
  return [u * u * s[0] + 2 * u * t * c[0] + t * t * e[0], u * u * s[1] + 2 * u * t * c[1] + t * t * e[1]];
}

/** 뼈대 위 t 지점에 매달린 버들잎 모양 깃털. 몸 쪽은 곧장 아래로, 끝 쪽은 바깥 아래로 눕는다. */
function feather(side: 1 | -1, t: number, length: number, tilt: number) {
  const [bx, by] = arm(side, t);
  const angle = ((94 - 66 * t + tilt) * Math.PI) / 180;
  const dx = side * Math.cos(angle);
  const dy = Math.sin(angle);
  const tip: Point = [bx + dx * length, by + dy * length];
  const w = length * 0.13;
  const [nx, ny] = [-dy * w, dx * w];
  const [mx, my] = [bx + dx * length * 0.5, by + dy * length * 0.5];
  const f = (n: number) => n.toFixed(1);
  return {
    tip,
    outline: `M${f(bx)} ${f(by)} Q${f(mx + nx)} ${f(my + ny)} ${f(tip[0])} ${f(tip[1])} Q${f(mx - nx)} ${f(my - ny)} ${f(bx)} ${f(by)}Z`,
    shaft: `M${f(bx)} ${f(by)} L${f(bx + dx * length * 0.9)} ${f(by + dy * length * 0.9)}`,
  };
}

/** 뒤에 그릴 줄부터. 첫째깃(끝쪽, 가장 김), 둘째깃(몸 쪽), 덮깃(짧고 맨 앞). */
const ROWS = [
  { from: 0.5, to: 1, count: 10, length: (k: number) => 96 + 44 * k, tilt: 6, stroke: "var(--color-soot)" },
  { from: 0.06, to: 0.62, count: 10, length: (k: number) => 92 + 10 * k, tilt: 2, stroke: "var(--color-soot)" },
  { from: 0.04, to: 0.96, count: 15, length: (k: number) => 30 + 26 * k, tilt: -2, stroke: "var(--color-ash)" },
];

function wing(side: 1 | -1) {
  return ROWS.flatMap((row) =>
    Array.from({ length: row.count }, (_, i) => {
      const k = i / (row.count - 1);
      const t = row.from + (row.to - row.from) * k;
      return { ...feather(side, t, row.length(k), row.tilt), stroke: row.stroke };
    }),
  );
}

const WINGS = { left: wing(-1), right: wing(1) };

// 그린 범위에 여백을 둘러 화면 영역을 정한다. 칸이 좁아도 날개 끝이 잘리지 않는다.
const VIEW_BOX = (() => {
  const points = [...WINGS.left, ...WINGS.right].flatMap((f) => [f.tip]);
  for (let t = 0; t <= 1; t += 0.1) points.push(arm(-1, t), arm(1, t));
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const pad = 8;
  const [x, y] = [Math.min(...xs) - pad, Math.min(...ys) - pad];
  return `${x.toFixed(0)} ${y.toFixed(0)} ${(Math.max(...xs) - x + pad).toFixed(0)} ${(Math.max(...ys) - y + pad).toFixed(0)}`;
})();

export function WingFill() {
  return (
    <svg viewBox={VIEW_BOX} preserveAspectRatio="xMidYMid meet" aria-hidden className="h-full max-h-56 w-full">
      {(["left", "right"] as const).map((key) => {
        const side = key === "left" ? -1 : 1;
        return (
          <g
            key={key}
            className="wing-flap"
            style={{ transformOrigin: `${CENTER + side * 14}px ${SHOULDER_Y}px`, "--side": side } as React.CSSProperties}
          >
            {WINGS[key].map((f, i) => (
              <g key={i}>
                <path d={f.outline} fill="var(--color-void)" stroke={f.stroke} strokeWidth="0.9" />
                <path d={f.shaft} stroke={f.stroke} strokeWidth="0.5" strokeOpacity="0.6" />
              </g>
            ))}
          </g>
        );
      })}
      {/* 두 날개가 만나는 곳의 서명 */}
      <text x={CENTER} y={SHOULDER_Y + 26} textAnchor="middle" className="font-gothic" fontSize="38" fill="var(--color-blood)">
        x
      </text>
    </svg>
  );
}
