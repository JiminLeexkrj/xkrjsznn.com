import { SKY_TOP, WORLD } from "./map";

const ASSETS = "/landing/neon/depth";

export const NIGHT_SKY = `${ASSETS}/sky.webp`;
const LEFT_RIGGING = `${ASSETS}/rigging-left.webp`;
const RIGHT_RIGGING = `${ASSETS}/rigging-right.webp`;
export const FOREGROUND_PLANES = [
  { src: LEFT_RIGGING, x: 485, y: 490, width: 262 },
  { src: RIGHT_RIGGING, x: 1200, y: 469, width: 286 },
  { src: LEFT_RIGGING, x: 890, y: 890, width: 250 },
  { src: RIGHT_RIGGING, x: 1815, y: 322, width: 272 },
] as const;

// x와 y는 지붕의 이동량을 1로 볼 때의 각 레이어 이동량이다.
export const CITY_PLANES = [
  { id: "district", src: `${ASSETS}/district.webp`, x: 0.15, y: 0.13, aspect: 2.5, horizon: 0.75, portrait: 0.62, base: 0.8, opacity: 0.61 },
  { id: "haze", src: `${ASSETS}/haze.webp`, x: 0.26, y: 0.21, aspect: 3, horizon: 0.83, portrait: 0.74, base: 0.62, opacity: 0.38 },
  { id: "arcades", src: `${ASSETS}/arcades.webp`, x: 0.41, y: 0.32, aspect: 2.4, horizon: 1.05, portrait: 0.84, base: 0.87, opacity: 0.91 },
] as const;

type View = { width: number; height: number; scale: number };
type Camera = { x: number; y: number };
type CityPlane = (typeof CITY_PLANES)[number];

const MARGIN = 44;
const HORIZON_Y = 440;

export function cityPlaneLayout(plane: CityPlane, view: View) {
  const pan = Math.max(0, WORLD.width - view.width) * plane.x;
  const width = view.width + pan + MARGIN * 2;
  const height = width / plane.aspect;
  const horizon = view.height > view.width ? plane.portrait : plane.horizon;
  return { width, height, top: view.height * horizon - height * plane.base };
}

export function cityPlaneOffset(
  plane: CityPlane,
  layout: ReturnType<typeof cityPlaneLayout>,
  view: View,
  camera: Camera,
  still: boolean,
) {
  const x = still ? (WORLD.width - view.width) / 2 : camera.x;
  const heightFromHorizon = still ? 0 : camera.y + view.height / 2 - HORIZON_Y;
  return { x: (-MARGIN - x * plane.x) * view.scale, y: (layout.top - heightFromHorizon * plane.y) * view.scale };
}

export function skyOffset(view: View, camera: Camera, still: boolean) {
  if (still) return { x: 0, y: 0 };
  const horizontal = 0.5 - (camera.x + view.width / 2) / WORLD.width;
  const vertical = 0.5 - (camera.y + view.height / 2 - SKY_TOP) / (WORLD.height - SKY_TOP);
  return { x: horizontal * view.width * view.scale * 0.105, y: vertical * view.height * view.scale * 0.078 };
}

export function foregroundOffset(plane: (typeof FOREGROUND_PLANES)[number], view: View, camera: Camera) {
  return { x: (plane.x - camera.x * 1.12) * view.scale, y: (plane.y - camera.y * 1.08) * view.scale };
}
