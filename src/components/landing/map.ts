/**
 * 첫 화면 놀이터의 맵. 좌표 단위는 시안 그림의 픽셀(가로 2000 기준)이다.
 * y는 아래로 갈수록 커진다.
 */
export const WORLD = { width: 2000, height: 1133 };

/**
 * 카메라가 맵 위로 더 올라갈 수 있는 하늘의 끝. 맵 맨 위(0)와 가장 높은 지붕 사이가 좁아서,
 * 여기까지 올라가야 높은 지붕 위의 캐릭터가 화면 꼭대기에 붙지 않는다. 건물 구조와는 상관없다.
 */
export const SKY_TOP = -240;

/** 모든 건물이 서 있는 바닥 높이 */
export const GROUND_Y = 1064;

/** 캐릭터가 나갈 수 없는 맵의 좌우 끝 */
export const BOUNDS = { left: 53, right: 1929 };

/** 화면에 보이는 영역의 기준 크기. 실제 화면 비율에 맞춰 넓이가 비슷하도록 늘이거나 줄인다. */
export const VIEW = { width: 876, height: 418 };

/** 캐릭터의 충돌 상자 크기와 처음 서 있는 자리(발 가운데). 그림은 이보다 조금 크다. */
export const PLAYER = { width: 18, height: 38, spawnX: 780, spawnY: 536 };

/**
 * layer는 깊이. 1이 가장 뒤이고, 숫자가 클수록 앞에 있다.
 * banner를 주면 그 건물 처마 아래에 가로 간판을 단다.
 */
export type Building = {
  left: number;
  right: number;
  top: number;
  layer: number;
  material: "cyan" | "violet" | "magenta" | "teal";
  banner?: string;
};

export const RELAY: Building = {
  left: 1140, right: 1290, top: 315, layer: 2, material: "magenta", banner: "xkrjsznn",
};

/** 건물들. 앞 건물이 뒤 건물을 가리고, 가려진 테두리는 보이지도 밟히지도 않는다. 뒤에서부터 그린다. */
export const BUILDINGS: Building[] = [
  { left: 150, right: 396, top: 214, layer: 1, material: "violet" },
  { left: 1370, right: 1492, top: 140, layer: 1, material: "violet" },
  { left: 1740, right: 1892, top: 74, layer: 1, material: "cyan" },
  { left: 354, right: 605, top: 348, layer: 2, material: "violet" },
  RELAY,
  { left: 1510, right: 1620, top: 321, layer: 2, material: "teal" },
  { left: 53, right: 226, top: 516, layer: 3, material: "cyan" },
  { left: 700, right: 867, top: 536, layer: 3, material: "teal" },
  { left: 931, right: 1090, top: 444, layer: 3, material: "cyan" },
  { left: 1306, right: 1424, top: 438, layer: 3, material: "violet" },
  { left: 1642, right: 1802, top: 232, layer: 3, material: "cyan" },
  { left: 233, right: 351, top: 687, layer: 4, material: "violet" },
  { left: 484, right: 649, top: 684, layer: 4, material: "cyan" },
  { left: 1046, right: 1180, top: 645, layer: 4, material: "violet" },
  { left: 1452, right: 1580, top: 565, layer: 4, material: "magenta" },
  { left: 1780, right: 1929, top: 494, layer: 4, material: "teal" },
  { left: 53, right: 206, top: 823, layer: 5, material: "teal" },
  { left: 293, right: 450, top: 855, layer: 5, material: "violet" },
  { left: 690, right: 847, top: 824, layer: 5, material: "teal" },
  { left: 1165, right: 1325, top: 850, layer: 5, material: "cyan" },
  { left: 1585, right: 1750, top: 785, layer: 5, material: "magenta" },
];

/** 바닥(거리)은 가장 앞 건물과 같은 층이다. 그래서 바닥에서는 가장 앞 건물의 벽에 부딪힌다. */
export const GROUND_LAYER = Math.max(...BUILDINGS.map((b) => b.layer));

/** 위에서 내려오면 올라설 수 있는 지붕. 아래에서는 뚫고 올라간다. layer는 그 지붕을 가진 건물의 깊이. */
export type Floor = { y: number; x1: number; x2: number; layer: number };
/** 같은 층이거나 더 뒤에 있는 캐릭터를 막는 벽. 이 건물보다 앞에 있는 캐릭터는 그냥 지나간다. */
export type Wall = { x: number; y1: number; y2: number; layer: number };

type Span = [number, number];

/** 그림과 착지 판정이 함께 쓰는 처마의 돌출 폭. */
export function roofOverhang(left: number) {
  return 6 + (left % 4);
}

export function roofSpan({ left, right }: Building): Span {
  const overhang = roofOverhang(left);
  return [Math.max(BOUNDS.left, left - overhang), Math.min(BOUNDS.right, right + overhang)];
}

/** [from, to] 구간에서 cuts 구간들을 빼고 남은 조각들 */
function subtract(from: Span, cuts: Span[]): Span[] {
  let pieces: Span[] = [from];
  for (const [c1, c2] of cuts) {
    pieces = pieces.flatMap(([a, b]): Span[] => {
      if (c2 <= a || c1 >= b) return [[a, b]];
      const out: Span[] = [];
      if (c1 > a) out.push([a, c1]);
      if (c2 < b) out.push([c2, b]);
      return out;
    });
  }
  return pieces.filter(([a, b]) => b - a > 0.5);
}

/**
 * 앞 건물에 가려지지 않은 테두리만 골라 지붕과 벽으로 나눈다.
 * 선이 더 앞 층 건물의 안쪽을 지나면 가려진 것이고, 앞 건물의 테두리와 겹치기만 하면 보인다.
 */
export function visibleEdges(buildings: Building[]) {
  const floors: Floor[] = [];
  const walls: Wall[] = [];

  buildings.forEach((b) => {
    const front = buildings.filter((f) => f.layer > b.layer);

    const roofCuts = front.filter((f) => f.top < b.top).map((f): Span => [f.left, f.right]);
    for (const [x1, x2] of subtract(roofSpan(b), roofCuts)) floors.push({ y: b.top, x1, x2, layer: b.layer });

    for (const x of [b.left, b.right]) {
      const sideCuts = front.filter((f) => f.left < x && x < f.right).map((f): Span => [f.top, GROUND_Y]);
      for (const [y1, y2] of subtract([b.top, GROUND_Y], sideCuts)) walls.push({ x, y1, y2, layer: b.layer });
    }
  });

  // 모든 건물의 밑변이 이어진 바닥 한 줄
  floors.push({ y: GROUND_Y, x1: BOUNDS.left, x2: BOUNDS.right, layer: GROUND_LAYER });

  return { floors, walls };
}

/** 그려지지 않는 맵 양 끝의 막힌 벽. 하늘 위로도 끝없이 이어지고, 어느 층에 있든 막는다. */
export const BOUND_WALLS: Wall[] = [
  { x: BOUNDS.left, y1: -Infinity, y2: GROUND_Y, layer: Infinity },
  { x: BOUNDS.right, y1: -Infinity, y2: GROUND_Y, layer: Infinity },
];
