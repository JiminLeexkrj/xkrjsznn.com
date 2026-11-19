"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { profile } from "@/content/profile";
import { GROUND_Y, PLAYER, RELAY, SKY_TOP, VIEW, WORLD } from "./map";
import { type Body, type Input, STEP, idleInput, setJump, spawn, step } from "./physics";
import { createRelayCinematic, loadRelayImages, relayImpact, RELAY_CINEMATIC_MS, RELAY_FADE_AT, RELAY_REDUCED_MS } from "./relay-cinematic";
import { RELAY_GATE_AT } from "./relay-portal";
import { CITY_PLANES, FOREGROUND_PLANES, NIGHT_SKY, cityPlaneLayout, cityPlaneOffset, foregroundOffset, skyOffset } from "./parallax";

// ─── 화면 구도 ─────────────────────────────────────────────────────────────────

/** 캐릭터를 화면 위에서 이만큼 내려온 곳에 둔다. 머리 위로 올라갈 지붕들이 더 많이 보이게. */
const PLAYER_SCREEN_Y = 0.59;
const INTRO_PLAYER_SCREEN_Y = 0.79;
/** 바라보는 쪽을 더 보여 주는 정도(화면 너비 대비) */
const LOOK_AHEAD = 0.17;
const FOLLOW_X = 6;
const FOLLOW_Y = 4.5;
const FOLLOW_LOOK = 2.2;

/** 카메라가 움직일 수 있는 범위. 위쪽은 맵 위의 하늘까지. */
const CAMERA_BOUNDS = { left: 0, right: WORLD.width, top: SKY_TOP, bottom: WORLD.height };
const RELAY_X = (RELAY.left + RELAY.right) / 2;
const RELAY_RANGE = 47;
const ABOUT_PATH = "/about";

function ramp(time: number, start: number, end: number) {
  const t = Math.min(1, Math.max(0, (time - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

// ─── 캐릭터 그림 ───────────────────────────────────────────────────────────────

/** 스프라이트 한 칸의 크기와, 그 안에서 발 가운데의 위치 */
const SPRITE = { size: 64, footX: 32, footY: 58 };
const SPRITE_SHEET = "/landing/neon/white-wanderer.webp";
const SHEET_FRAMES = 25;

type Anim = "idle" | "run" | "jump" | "fall" | "land";
const ANIMS: Record<Anim, { start: number; frames: number; fps: number; loop: boolean }> = {
  idle: { start: 0, frames: 8, fps: 7, loop: true },
  run: { start: 8, frames: 8, fps: 16, loop: true },
  jump: { start: 16, frames: 3, fps: 14, loop: false },
  fall: { start: 19, frames: 3, fps: 9, loop: true },
  land: { start: 22, frames: 3, fps: 18, loop: false },
};

/** 달릴 때 뒤에 남는 잔상. 몇 프레임 전의 모습을 옅게 겹친다. */
const AFTERIMAGES = [
  { delay: 4, opacity: 0.13 },
  { delay: 8, opacity: 0.06 },
];

// ─── 조작 ──────────────────────────────────────────────────────────────────────

const KEYS = {
  left: ["ArrowLeft", "KeyA"],
  right: ["ArrowRight", "KeyD"],
  jump: ["Space", "ArrowUp", "KeyW"],
};

/** 화면 크기에 맞춘 배율과 보이는 영역. 시안의 화면 영역과 넓이가 비슷하도록 맞추되, 맵보다 넓게 보이지는 않게 한다. */
function viewport(screenW: number, screenH: number) {
  const byArea = Math.sqrt((screenW * screenH) / (VIEW.width * VIEW.height));
  const scale = Math.max(byArea, screenW / WORLD.width, screenH / WORLD.height);
  return { scale, width: screenW / scale, height: screenH / scale };
}

/** 카메라는 center를 가운데에 두려 하다가, 맵 끝(min, max)에 닿으면 멈춘다. 돌려주는 값은 화면의 왼쪽 또는 위쪽 끝. */
function clampCamera(center: number, view: number, min: number, max: number) {
  if (view >= max - min) return min + (max - min - view) / 2;
  return Math.min(Math.max(center - view / 2, min), max - view);
}

/** 화면에 떠다니는 빛 알갱이. 서버와 브라우저가 같은 배치를 그리도록 고정된 수열로 만든다. */
const MOTES = Array.from({ length: 16 }, (_, i) => {
  // 정수 연산만 써서 서버와 브라우저의 소수점 오차가 끼어들지 않게 한다
  const r = (n: number) => (((i + 1) * 2654435761 + n * 40503) % 1000) / 1000;
  return {
    left: `${Math.round(r(1) * 100)}%`,
    top: `${40 + Math.round(r(2) * 70)}%`,
    size: `${1 + Math.round(r(3) * 2)}px`,
    duration: `${14 + Math.round(r(4) * 16)}s`,
    delay: `${-Math.round(r(5) * 30)}s`,
    dx: `${Math.round((r(6) - 0.5) * 120)}px`,
    opacity: String(Math.round(14 + r(7) * 36) / 100),
    violet: r(8) < 0.35,
  };
});

const RAIN = Array.from({ length: 24 }, (_, i) => ({
  left: `${(i * 41) % 112}%`,
  height: `${11 + (i * 17) % 24}px`,
  "--fall-time": `${1.45 + (i % 6) * 0.19}s`,
  "--fall-delay": `${-(i * 0.37)}s`,
}));

const TOUCH_BUTTON =
  "grid size-14 place-items-center rounded-full border border-bone/25 bg-void/65 text-bone/90 backdrop-blur-sm active:bg-bone/20";

/** 첫 화면의 놀이터. 건물 위를 작은 흰 검객이 뛰어다닌다. world에는 맵 좌표로 그린 건물 그림을 넘긴다. */
export function Playground({ world }: { world: ReactNode }) {
  const router = useRouter();
  const sceneRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const skyRef = useRef<HTMLImageElement>(null);
  const cityPlanesRef = useRef<(HTMLImageElement | null)[]>([]);
  const foregroundRef = useRef<(HTMLImageElement | null)[]>([]);
  const heroRef = useRef<HTMLDivElement>(null);
  const ghostRefs = useRef<(HTMLDivElement | null)[]>([]);
  const glowRef = useRef<HTMLDivElement>(null);
  const impactRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const promptRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const curtainRef = useRef<HTMLDivElement>(null);
  const enterRelay = useRef<(() => void) | null>(null);
  const input = useRef<Input>(idleInput());
  const [scale, setScale] = useState(0);
  const [started, setStarted] = useState(false);
  const [relayReady, setRelayReady] = useState(false);
  const [cinematic, setCinematic] = useState<"full" | "reduced">();

  useEffect(() => {
    const scene = sceneRef.current;
    const stage = stageRef.current;
    const hero = heroRef.current;
    const glow = glowRef.current;
    const sky = skyRef.current;
    const planes = cityPlanesRef.current;
    const foreground = foregroundRef.current;
    const impact = impactRef.current;
    const ring = ringRef.current;
    const prompt = promptRef.current;
    const canvas = canvasRef.current;
    const curtain = curtainRef.current;
    if (!scene || !stage || !hero || !glow || !sky || !impact || !ring || !prompt || !canvas || !curtain) return;

    const body: Body = spawn();
    const camera = { x: 0, y: 0, look: LOOK_AHEAD, anchorY: INTRO_PLAYER_SCREEN_Y };
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let relayImages: Awaited<ReturnType<typeof loadRelayImages>> | undefined;
    if (!reducedMotion.matches) void loadRelayImages(SPRITE_SHEET).then((images) => { relayImages = images; });
    const impactPoint = { x: 0, y: 0 };
    let impactAnimation: Animation | undefined;
    let view = viewport(window.innerWidth, window.innerHeight);
    let cityLayouts: ReturnType<typeof cityPlaneLayout>[];
    let snapCamera = true;
    let moved = false;
    let nearRelay = false;
    let prefetched = false;
    let shot: { elapsed: number; startX: number; art: ReturnType<typeof createRelayCinematic> } | undefined;

    const sprite = { anim: "idle" as Anim, time: 0, wasGrounded: true };
    const history: { x: number; y: number; facing: number; frame: number }[] = [];

    function atRelay() {
      return body.grounded && body.y === RELAY.top && body.layer === RELAY.layer
        && Math.abs(body.x - RELAY_X) <= RELAY_RANGE;
    }

    enterRelay.current = () => {
      if (shot || !atRelay()) return;
      const art = reducedMotion.matches ? null : createRelayCinematic(canvas!, relayImages);
      shot = { elapsed: 0, startX: body.x - RELAY_X, art };
      release();
      body.vx = 0;
      body.facing = 1;
      impactAnimation?.cancel();
      setRelayReady(false);
      setCinematic(art ? "full" : "reduced");
    };

    function showLanding(speed: number) {
      if (speed < 290 || reducedMotion.matches) return;
      impactPoint.x = body.x;
      impactPoint.y = body.y;
      const onRelay = body.y === RELAY.top && body.layer === RELAY.layer;
      ring!.dataset.relay = String(onRelay);
      impactAnimation?.cancel();
      impactAnimation = ring!.animate(
        [
          { opacity: 0.86, transform: "scale(0.25)" },
          { opacity: 0, transform: onRelay ? "scale(2.35, 1.4)" : "scale(1.25, 0.85)" },
        ],
        { duration: onRelay ? 620 : 370, easing: "cubic-bezier(.18,.75,.33,1)" },
      );
    }

    function resize() {
      view = viewport(window.innerWidth, window.innerHeight);
      cityLayouts = CITY_PLANES.map((plane, index) => {
        const layout = cityPlaneLayout(plane, view);
        const image = planes[index];
        if (image) {
          image.style.width = `${layout.width * view.scale}px`;
          image.style.height = `${layout.height * view.scale}px`;
        }
        return layout;
      });
      setScale(view.scale);
      snapCamera = true;
    }
    resize();

    /** 지금 상태에 맞는 동작과 그 프레임 */
    function animate(dt: number) {
      const landed = body.grounded && !sprite.wasGrounded;
      sprite.wasGrounded = body.grounded;
      const current = ANIMS[sprite.anim];
      const finished = !current.loop && sprite.time * current.fps >= current.frames;

      let next: Anim;
      if (!body.grounded) next = body.vy < -160 ? "jump" : "fall";
      else if (landed) next = body.vx ? "run" : "land";
      else if (sprite.anim === "land" && !finished && !body.vx) next = "land";
      else next = body.vx ? "run" : "idle";

      if (next !== sprite.anim) {
        sprite.anim = next;
        sprite.time = 0;
      } else sprite.time += dt;

      const { start, frames, fps, loop } = ANIMS[sprite.anim];
      const raw = Math.floor(sprite.time * fps);
      return start + (loop ? raw % frames : Math.min(raw, frames - 1));
    }

    function place(el: HTMLDivElement, x: number, y: number, facing: number, frame: number) {
      const s = view.scale;
      const size = SPRITE.size * s;
      const sx = (x - camera.x - SPRITE.footX) * s;
      const sy = (y - camera.y - SPRITE.footY) * s;
      if (el.dataset.size !== String(size)) {
        el.dataset.size = String(size);
        el.style.backgroundSize = `${size * SHEET_FRAMES}px ${size}px`;
        el.style.width = `${size}px`;
        el.style.height = `${size}px`;
      }
      el.style.backgroundPosition = `${-frame * size}px 0`;
      el.style.transform = `translate3d(${sx}px, ${sy}px, 0) scaleX(${facing})`;
    }

    function render(dt: number, elapsed: number) {
      // 카메라: 캐릭터를 화면 가운데보다 조금 아래에 두고, 바라보는 쪽을 조금 더 보여 준다
      const k = (rate: number) => (snapCamera ? 1 : 1 - Math.exp(-rate * dt));
      const portrait = view.height > view.width;
      const art = shot?.art;
      const framing = art ? ramp(elapsed, 0, 515) : 0;
      const aerial = art ? ramp(elapsed, 940, 1270) - ramp(elapsed, 2310, 2710) : 0;
      const lead = portrait ? 0.095 : LOOK_AHEAD;
      const anchorY = moved ? PLAYER_SCREEN_Y : portrait ? 0.72 : INTRO_PLAYER_SCREEN_Y;
      camera.look += (body.facing * lead * (1 - framing) - camera.look) * k(FOLLOW_LOOK);
      camera.anchorY += (anchorY - camera.anchorY) * k(FOLLOW_Y);
      const centerX = body.x + (RELAY_X - body.x) * framing + camera.look * view.width;
      const centerY = body.y - PLAYER.height / 2 - (camera.anchorY - 0.5) * view.height - 8 * framing - 28 * aerial;
      const { left, right, top, bottom } = CAMERA_BOUNDS;
      camera.x += (clampCamera(centerX, view.width, left, right) - camera.x) * k(FOLLOW_X);
      camera.y += (clampCamera(centerY, view.height, top, bottom) - camera.y) * k(FOLLOW_Y);
      snapCamera = false;

      const s = view.scale;
      stage!.style.transform = `translate3d(${-camera.x * s}px, ${(SKY_TOP - camera.y) * s}px, 0)`;
      if (art) {
        const { joltX, joltY, kick, tilt } = relayImpact(elapsed);
        const zoom = 1 + framing * (portrait ? 0.25 : 0.37) - aerial * 0.055
          + 0.07 * ramp(elapsed, RELAY_GATE_AT, RELAY_FADE_AT) + kick;
        const hush = ramp(elapsed, 1880, 2220) - ramp(elapsed, 2365, 2740);
        scene!.style.transform = `translate(${joltX}px, ${joltY}px) rotate(${tilt}deg) scale(${zoom})`;
        scene!.style.setProperty("--relay-shade", String(framing * 0.17 + hush * 0.47));
      }

      const still = reducedMotion.matches;
      const skyPosition = skyOffset(view, camera, still);
      sky!.style.transform = `translate3d(${skyPosition.x}px, ${skyPosition.y}px, 0)`;
      CITY_PLANES.forEach((plane, index) => {
        const image = planes[index];
        if (!image) return;
        const position = cityPlaneOffset(plane, cityLayouts[index], view, camera, still);
        image.style.transform = `translate3d(${position.x}px, ${position.y}px, 0)`;
      });
      if (!still) {
        const riggingVisible = 1 - ramp(body.y, GROUND_Y - 175, GROUND_Y - 20);
        scene!.style.setProperty("--rigging-opacity", String(riggingVisible * 0.88));
        FOREGROUND_PLANES.forEach((plane, index) => {
          const image = foreground[index];
          if (!image) return;
          const position = foregroundOffset(plane, view, camera);
          image.style.transform = `translate3d(${position.x}px, ${position.y}px, 0)`;
        });
      }

      // 캐릭터와 잔상
      const frame = animate(dt);
      place(hero!, body.x, body.y, body.facing, frame);
      if (art && shot) {
        const blend = ramp(elapsed, 55, 270);
        hero!.style.opacity = String(1 - blend);
        canvas!.style.opacity = String(blend);
        art.draw(elapsed, shot.startX, (RELAY_X - camera.x) * s, (RELAY.top - camera.y) * s, s);
      }
      history.unshift({ x: body.x, y: body.y, facing: body.facing, frame });
      history.length = Math.min(history.length, 12);
      const dashing = !shot && body.vx !== 0 && (sprite.anim === "run" || !body.grounded);
      AFTERIMAGES.forEach(({ delay, opacity }, i) => {
        const el = ghostRefs.current[i];
        const past = history[delay];
        if (!el) return;
        if (!past || !dashing) {
          el.style.opacity = "0";
          return;
        }
        el.style.opacity = String(opacity);
        place(el, past.x, past.y, past.facing, past.frame);
      });

      // 발밑에 번지는 빛. 땅에 있을 때만.
      const gw = 42 * s, gh = 9 * s;
      glow!.style.transform = `translate3d(${(body.x - camera.x) * s - gw / 2}px, ${(body.y - camera.y) * s - gh / 2}px, 0)`;
      glow!.style.width = `${gw}px`;
      glow!.style.height = `${gh}px`;
      glow!.style.opacity = body.grounded ? String(0.55 * (1 - framing)) : "0";
      if (impactAnimation?.playState === "running") {
        const x = (impactPoint.x - camera.x) * s;
        const y = (impactPoint.y - camera.y) * s;
        impact!.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${s})`;
      }

      if (!moved && (body.vx !== 0 || !body.grounded)) {
        moved = true;
        setStarted(true);
      }

      if (shot) {
        const dim = art ? ramp(elapsed, RELAY_FADE_AT, RELAY_CINEMATIC_MS - 120) : ramp(elapsed, 0, 400);
        curtain!.style.opacity = String(dim);
        return;
      }

      const ready = atRelay();
      if (ready !== nearRelay) {
        nearRelay = ready;
        setRelayReady(ready);
        if (ready && !prefetched) {
          prefetched = true;
          router.prefetch(ABOUT_PATH);
        }
      }
      if (ready) prompt!.style.transform = `translate3d(${(body.x - camera.x) * s}px, ${(body.y - camera.y - 49) * s}px, 0)`;
    }

    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const down = event.type === "keydown";
      if (event.code === "ArrowDown" && down && !event.repeat && atRelay()) {
        event.preventDefault();
        enterRelay.current?.();
        return;
      }
      if (shot) return;
      if (down && event.code === "Space" && event.target instanceof HTMLElement
        && event.target.closest("button, a")) return;
      const keys = input.current;
      if (KEYS.left.includes(event.code)) keys.left = down;
      else if (KEYS.right.includes(event.code)) keys.right = down;
      else if (KEYS.jump.includes(event.code)) setJump(keys, down);
      else return;
      // 화살표와 스페이스가 페이지를 스크롤하거나 버튼을 누르지 않게 한다
      event.preventDefault();
    }

    // 다른 창으로 넘어가면 눌린 키를 모두 놓은 것으로 본다
    function release() {
      input.current = idleInput();
    }

    let frame = 0;
    let last = performance.now();
    let pending = 0;
    let fallback: number | undefined;
    function tick(now: number) {
      // 탭을 오래 비웠다 돌아와도 한꺼번에 멀리 날아가지 않게 한 프레임을 짧게 자른다
      const dt = Math.max(0, Math.min((now - last) / 1000, 0.1));
      last = now;
      if (shot) {
        shot.elapsed += dt * 1000;
        render(dt, shot.elapsed);
        if (shot.elapsed >= (shot.art ? RELAY_CINEMATIC_MS : RELAY_REDUCED_MS)) {
          router.push(ABOUT_PATH);
          fallback = window.setTimeout(() => {
            // 경로 전환이 지연돼도 검은 화면에 갇히지 않도록 조작을 복구한다.
            shot = undefined;
            nearRelay = false;
            scene!.style.transform = "";
            scene!.style.removeProperty("--relay-shade");
            hero!.style.opacity = "";
            canvas!.style.opacity = "";
            curtain!.style.opacity = "";
            setCinematic(undefined);
            last = performance.now();
            frame = requestAnimationFrame(tick);
          }, 2800);
          return;
        }
        frame = requestAnimationFrame(tick);
        return;
      }
      pending += dt;
      while (pending >= STEP) {
        const wasGrounded = body.grounded;
        const speed = body.vy;
        step(body, input.current, STEP);
        if (!wasGrounded && body.grounded) showLanding(speed);
        pending -= STEP;
      }
      render(dt, 0);
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);

    window.addEventListener("resize", resize);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", release);
    return () => {
      cancelAnimationFrame(frame);
      impactAnimation?.cancel();
      window.clearTimeout(fallback);
      enterRelay.current = null;
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", release);
    };
  }, [router]);

  /** 손가락으로 누르고 있는 동안 버튼의 data-key 입력을 켜 둔다 */
  function onTouch(event: React.PointerEvent<HTMLButtonElement>) {
    if (cinematic) return;
    const on = event.type === "pointerdown";
    if (on) event.currentTarget.setPointerCapture(event.pointerId);
    const key = event.currentTarget.dataset.key;
    if (key === "jump") setJump(input.current, on);
    else if (key === "left" || key === "right") input.current[key] = on;
  }
  const touch = {
    onPointerDown: onTouch,
    onPointerUp: onTouch,
    onPointerCancel: onTouch,
    onLostPointerCapture: onTouch,
    onContextMenu: (event: React.MouseEvent) => event.preventDefault(),
  };

  // 건물 그림은 맵 위의 하늘(SKY_TOP)부터 그린다
  const stageSize = { width: WORLD.width * scale, height: (WORLD.height - SKY_TOP) * scale };
  const sprite = "pointer-events-none absolute top-0 left-0 bg-no-repeat will-change-transform";

  return (
    <div className="landing-sky fixed inset-0 overflow-hidden" data-cinematic={cinematic}>
      {/* 첫 계산이 끝나기 전에는 엉뚱한 곳이 보이지 않도록 숨겨 둔다 */}
      <div ref={sceneRef} aria-hidden className="absolute inset-0 transition-opacity duration-700" style={{ opacity: scale ? 1 : 0 }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- 패럴랙스 레이어 크기와 위치를 카메라 루프에서 제어한다 */}
        <img
          ref={skyRef}
          src={NIGHT_SKY}
          alt=""
          draggable={false}
          fetchPriority="high"
          className="landing-depth-sky pointer-events-none absolute max-w-none will-change-transform select-none"
        />
        {CITY_PLANES.map((plane, index) => (
          // eslint-disable-next-line @next/next/no-img-element -- 맵 좌표에서 움직이는 투명 배경 레이어
          <img
            key={plane.id}
            ref={(element) => { cityPlanesRef.current[index] = element; }}
            src={plane.src}
            alt=""
            draggable={false}
            className={`landing-depth-plane landing-depth-${plane.id}`}
            style={{ opacity: plane.opacity }}
          />
        ))}

        <div className="pointer-events-none absolute inset-0">
          {RAIN.map((drop) => (
            <span key={drop.left} className="landing-rain" style={drop as React.CSSProperties} />
          ))}
        </div>

        <div ref={stageRef} className="absolute top-0 left-0 will-change-transform" style={stageSize}>
          {world}
        </div>

        <div ref={glowRef} className="landing-foot-glow pointer-events-none absolute top-0 left-0 transition-opacity duration-150" />
        <div ref={impactRef} className="pointer-events-none absolute top-0 left-0 origin-top-left">
          <div ref={ringRef} className="landing-impact-ring" />
        </div>
        {AFTERIMAGES.map((_, i) => (
          <div
            key={i}
            ref={(el) => {
              ghostRefs.current[i] = el;
            }}
            className={sprite}
            style={{ opacity: 0, backgroundImage: `url(${SPRITE_SHEET})` }}
          />
        ))}
        <div ref={heroRef} className={`${sprite} landing-wanderer`} style={{ backgroundImage: `url(${SPRITE_SHEET})` }} />

        <div className="pointer-events-none absolute inset-0">
          {MOTES.map((m, i) => (
            <span
              key={i}
              className={`landing-mote ${m.violet ? "landing-mote-violet" : ""}`}
              style={
                {
                  left: m.left,
                  top: m.top,
                  width: m.size,
                  height: m.size,
                  "--duration": m.duration,
                  "--delay": m.delay,
                  "--dx": m.dx,
                  "--opacity": m.opacity,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
        <div className="landing-near-rigging pointer-events-none absolute inset-0">
          {FOREGROUND_PLANES.map((plane, index) => (
            // eslint-disable-next-line @next/next/no-img-element -- 전경 구조물도 카메라와 함께 이동한다
            <img
              key={plane.x}
              ref={(element) => { foregroundRef.current[index] = element; }}
              src={plane.src}
              alt=""
              draggable={false}
              className="landing-depth-plane landing-depth-prop"
              style={{ width: plane.width * scale }}
            />
          ))}
        </div>
        <div className="landing-vignette pointer-events-none absolute inset-0" />
        <div className="landing-relay-shade pointer-events-none absolute inset-0" />
        <canvas ref={canvasRef} className="landing-relay-canvas" />
      </div>

      <button
        ref={promptRef}
        type="button"
        hidden={!relayReady || !!cinematic}
        aria-keyshortcuts="ArrowDown"
        className="landing-relay-prompt"
        onClick={() => enterRelay.current?.()}
      >
        <span>
          <kbd aria-hidden>↓</kbd>
          들어가기
        </span>
      </button>
      <span className="sr-only" role="status">
        {cinematic ? "소개 페이지로 이동합니다." : relayReady && "아래 방향키를 누르거나 들어가기 버튼을 선택하세요."}
      </span>
      <div aria-hidden className="landing-cinematic-bars" />
      <div ref={curtainRef} aria-hidden className="landing-cinematic-curtain" />

      {/* 처음 들어왔을 때의 제목. 캐릭터를 움직이기 시작하면 사라진다. */}
      <div
        aria-hidden
        className="landing-title-card pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center px-5 pt-[clamp(3.25rem,12vh,8rem)] pb-16 text-center transition-opacity duration-700 motion-reduce:transition-none landscape:items-start landscape:pl-[8vw] landscape:text-left"
        style={{ opacity: started || !scale ? 0 : 1 }}
      >
        <span className="landing-title font-gothic text-[clamp(3.25rem,7.5vw,6.75rem)] leading-[0.95] text-[#eefbff]">
          {profile.code}
        </span>
        <span className="mt-4 font-ko text-xs tracking-[0.12em] text-[#c7d6ee] sm:text-sm">
          {profile.name.ko} · {profile.name.en}
        </span>
      </div>

      {/* 조작 안내. 키보드가 있는 기기에서만. */}
      <p
        aria-hidden
        className="landing-controls pointer-events-none absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-4 hidden min-h-11 items-center gap-1.5 rounded-full border border-bone/15 bg-void/65 px-3 font-ko text-xs text-bone/85 backdrop-blur-sm sm:left-8 sm:px-4 pointer-fine:flex"
      >
        <kbd className="landing-key">←</kbd> <kbd className="landing-key">→</kbd> 이동
        <span className="mx-1 h-3 w-px bg-bone/25 sm:mx-2" />
        <kbd className="landing-key">Space</kbd> 경공
      </p>

      {/* 키보드가 없는 기기에서만 보이는 조작 버튼. 키보드 사용자에게는 필요 없어 초점을 받지 않는다. */}
      <div
        aria-hidden
        className="landing-controls absolute inset-x-4 bottom-24 hidden touch-none justify-between select-none pointer-coarse:flex"
      >
        <div className="flex gap-3">
          <button type="button" tabIndex={-1} data-key="left" {...touch} className={TOUCH_BUTTON}>
            ◀
          </button>
          <button type="button" tabIndex={-1} data-key="right" {...touch} className={TOUCH_BUTTON}>
            ▶
          </button>
        </div>
        <button type="button" tabIndex={-1} data-key="jump" {...touch} className={TOUCH_BUTTON}>
          ▲
        </button>
      </div>
    </div>
  );
}
