import { BOUND_WALLS, BUILDINGS, GROUND_LAYER, PLAYER, visibleEdges } from "./map";

// 보이는 테두리는 그리는 데에도, 부딪히는 데에도 똑같이 쓴다
export const EDGES = visibleEdges(BUILDINGS);
const WALLS = [...EDGES.walls, ...BOUND_WALLS];

// 속도는 맵 좌표/초, 가속도는 맵 좌표/초².
const RUN_SPEED = 340;
const JUMP_START_SPEED = 720;
const JUMP_PEAK_SPEED = 1320;
const JUMP_LIFT_DURATION = 7 / 120;
const JUMP_LIFT_ACCEL = (JUMP_PEAK_SPEED - JUMP_START_SPEED) / JUMP_LIFT_DURATION;
const RISE_GRAVITY = 3600;
const RELEASE_GRAVITY = 6900;
const FALL_GRAVITY = 4240;
const MAX_FALL = 1700;
/** 발판에서 막 떨어진 뒤에도 점프를 받아 주는 시간 */
const COYOTE_TIME = 0.08;
/** 착지 직전에 누른 점프를 기억해 두는 시간 */
const JUMP_BUFFER = 0.12;
const EPS = 0.01;

/** 물리는 고정된 간격으로 계산해 화면 주사율과 상관없이 같은 느낌이 나게 한다 */
export const STEP = 1 / 120;

const HALF_W = PLAYER.width / 2;

/** 키보드와 터치 버튼이 함께 쓰는 입력. pressed와 released는 step이 한 번 읽고 지운다. */
export type Input = { left: boolean; right: boolean; jump: boolean; pressed: boolean; released: boolean };

export const idleInput = (): Input => ({ left: false, right: false, jump: false, pressed: false, released: false });

export function setJump(input: Input, down: boolean) {
  if (down && !input.jump) input.pressed = true;
  if (!down && input.jump) input.released = true;
  input.jump = down;
}

/**
 * 캐릭터. x는 가운데, y는 발끝.
 * layer는 마지막으로 밟은 지붕의 깊이다. 공중에 있는 동안에도 그대로 유지된다.
 */
export type Body = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 바라보는 방향. 1은 오른쪽, -1은 왼쪽. 멈춰도 마지막 방향을 유지한다. */
  facing: 1 | -1;
  layer: number;
  grounded: boolean;
  coyote: number;
  buffer: number;
  liftTime: number;
  shortJump: boolean;
};

/** (x, y)에서 발밑에 있는 지붕. 여러 개면 가장 앞의 것. */
export function floorAt(x: number, y: number) {
  return EDGES.floors
    .filter((f) => f.y === y && x + HALF_W > f.x1 && x - HALF_W < f.x2)
    .sort((a, b) => b.layer - a.layer)[0];
}

export function spawn(): Body {
  const { spawnX: x, spawnY: y } = PLAYER;
  const layer = floorAt(x, y)?.layer ?? GROUND_LAYER;
  return { x, y, vx: 0, vy: 0, facing: 1, layer, grounded: true, coyote: 0, buffer: 0, liftTime: 0, shortJump: false };
}

export function step(body: Body, input: Input, dt: number) {
  const vx = ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * RUN_SPEED;
  body.vx = vx;
  if (vx) body.facing = vx > 0 ? 1 : -1;

  // 옆으로: 같은 층이나 더 앞 층 건물의 벽에 막힌다. 뒤 건물의 벽은 캐릭터 뒤에 있으니 지나간다.
  const top = body.y - PLAYER.height;
  let nx = body.x + vx * dt;
  for (const wall of WALLS) {
    if (wall.layer < body.layer) continue;
    if (top >= wall.y2 || body.y <= wall.y1) continue;
    if (vx > 0 && body.x + HALF_W <= wall.x + EPS && nx + HALF_W > wall.x) nx = wall.x - HALF_W;
    if (vx < 0 && body.x - HALF_W >= wall.x - EPS && nx - HALF_W < wall.x) nx = wall.x + HALF_W;
  }
  body.x = nx;

  // 위아래로: 점프, 중력, 착지
  body.coyote -= dt;
  body.buffer -= dt;
  if (input.pressed) body.buffer = JUMP_BUFFER;
  input.pressed = false;
  if (body.buffer > 0 && (body.grounded || body.coyote > 0)) {
    body.vy = -JUMP_START_SPEED;
    body.liftTime = input.jump ? JUMP_LIFT_DURATION : 0;
    body.shortJump = !input.jump;
    body.grounded = false;
    body.coyote = 0;
    body.buffer = 0;
  } else if ((input.released || !input.jump) && body.vy < 0) {
    body.liftTime = 0;
    body.shortJump = true;
  }
  input.released = false;

  // 발을 떼자마자 움직이고, 짧은 시간 동안 위쪽으로 더 가속한다.
  // 키를 놓으면 속도를 잘라내지 않고 더 큰 중력으로 상승을 끝낸다.
  const lift = Math.min(body.liftTime, dt);
  body.liftTime -= lift;
  const afterLift = body.vy - JUMP_LIFT_ACCEL * lift;
  const rest = dt - lift;
  const gravity = afterLift >= 0 ? FALL_GRAVITY : body.shortJump ? RELEASE_GRAVITY : RISE_GRAVITY;
  const nextVy = Math.min(afterLift + gravity * rest, MAX_FALL);
  let ny = body.y + (body.vy + afterLift) * lift / 2 + (afterLift + nextVy) * rest / 2;
  body.vy = nextVy;
  const wasGrounded = body.grounded;
  body.grounded = false;
  if (body.vy >= 0) {
    // 내려오는 길에 지나친 지붕 가운데 가장 높은 것(높이가 같으면 더 앞 층)에 서고, 그 지붕의 층으로 옮겨 간다.
    // 층과 상관없이 어느 지붕이든 위에서는 밟을 수 있고, 아래에서 올라갈 때는 뚫고 지나간다.
    let landing: (typeof EDGES.floors)[number] | undefined;
    for (const floor of EDGES.floors) {
      if (body.x + HALF_W <= floor.x1 || body.x - HALF_W >= floor.x2) continue;
      if (body.y > floor.y + EPS || ny < floor.y) continue;
      if (!landing || floor.y < landing.y || (floor.y === landing.y && floor.layer > landing.layer)) landing = floor;
    }
    if (landing) {
      ny = landing.y;
      body.vy = 0;
      body.grounded = true;
      body.layer = landing.layer;
      body.liftTime = 0;
      body.shortJump = false;
    }
  }
  body.y = ny;
  if (wasGrounded && !body.grounded) body.coyote = COYOTE_TIME;
}
