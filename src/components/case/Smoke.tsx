"use client";

import { useEffect, useRef } from "react";

/*
 * 화면 뒤의 연기. GPU에서 실제 유체(Navier–Stokes)를 풀어 연기가 말리고 퍼지고 흩어지게 한다.
 * - 가만히 두면 바닥에서 옅은 연기가 이따금 피어올라 천천히 흐른다.
 * - 누르고 있으면 그 자리에서 짙은 연기가 뿜어져 나온다.
 * WebGL2와 반정밀도 실수 텍스처가 없으면 검은 바탕 그대로 둔다.
 */

// 속도장은 거칠게, 연기 농도는 곱게 푼다. 숫자는 짧은 변의 칸 수.
const SIM_RES = 128;
const DYE_RES = 768;
const PRESSURE_ITERATIONS = 20;
const VELOCITY_DISSIPATION = 0.25;
const DYE_DISSIPATION = 0.5; // 뿜은 연기가 2초 남짓이면 흩어진다
const CURL = 5; // 소용돌이를 조금만 살려 실처럼 찢어지지 않고 뭉게뭉게 말리게 한다
const BUOYANCY = 30; // 연기가 짙은 곳은 위로 뜬다

const SPRAY_RADIUS = 0.0045;
const SPRAY_DYE = 0.22;
const SPRAY_BURST = 130; // 누르고만 있어도 뭉게뭉게 퍼지도록 사방으로 미는 힘
const SPRAY_FOLLOW = 120; // 끌면 그 방향으로 쓸려 간다 (포인터 속도, 화면 비율/초 기준)

const AMBIENT_DYE = 0.5; // 저절로 피어오르는 연기의 짙기

// 연기 색. 사이트의 보라(--color-violet, #8b6cff)를 쓴다. "#514843" "#d5340b"
const SMOKE_COLOR = "#807272";

function rgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] as const;
}

const VERTEX = `#version 300 es
in vec2 aPos;
uniform vec2 texel;
out vec2 vUv, vL, vR, vT, vB;
void main() {
  vUv = aPos * 0.5 + 0.5;
  vL = vUv - vec2(texel.x, 0.0);
  vR = vUv + vec2(texel.x, 0.0);
  vT = vUv + vec2(0.0, texel.y);
  vB = vUv - vec2(0.0, texel.y);
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv, vL, vR, vT, vB;
out vec4 outColor;
`;

const SPLAT = `${HEAD}
uniform sampler2D uTarget;
uniform float aspect, radius;
uniform vec3 color;
uniform vec2 point;
void main() {
  vec2 p = vUv - point;
  p.x *= aspect;
  vec3 base = texture(uTarget, vUv).xyz;
  outColor = vec4(base + exp(-dot(p, p) / radius) * color, 1.0);
}`;

const ADVECT = `${HEAD}
uniform sampler2D uVelocity, uSource;
uniform vec2 simTexel, texel;
uniform float dt, dissipation, diffuse;
void main() {
  vec2 coord = vUv - dt * texture(uVelocity, vUv).xy * simTexel;
  vec4 c = texture(uSource, coord);
  // 진짜 연기처럼 가장자리가 조금씩 번지게 이웃과 섞는다
  vec4 around = 0.25 * (
    texture(uSource, coord + vec2(texel.x, 0.0)) + texture(uSource, coord - vec2(texel.x, 0.0)) +
    texture(uSource, coord + vec2(0.0, texel.y)) + texture(uSource, coord - vec2(0.0, texel.y))
  );
  outColor = mix(c, around, diffuse) / (1.0 + dissipation * dt);
}`;

const DIVERGENCE = `${HEAD}
uniform sampler2D uVelocity;
void main() {
  float L = texture(uVelocity, vL).x;
  float R = texture(uVelocity, vR).x;
  float T = texture(uVelocity, vT).y;
  float B = texture(uVelocity, vB).y;
  vec2 C = texture(uVelocity, vUv).xy;
  // 화면 가장자리는 벽처럼 되튕긴다
  if (vL.x < 0.0) L = -C.x;
  if (vR.x > 1.0) R = -C.x;
  if (vT.y > 1.0) T = -C.y;
  if (vB.y < 0.0) B = -C.y;
  outColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
}`;

const CURL_SHADER = `${HEAD}
uniform sampler2D uVelocity;
void main() {
  float L = texture(uVelocity, vL).y;
  float R = texture(uVelocity, vR).y;
  float T = texture(uVelocity, vT).x;
  float B = texture(uVelocity, vB).x;
  outColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
}`;

const FORCES = `${HEAD}
uniform sampler2D uVelocity, uCurl, uDye;
uniform float curl, buoyancy, dt;
void main() {
  float L = texture(uCurl, vL).x;
  float R = texture(uCurl, vR).x;
  float T = texture(uCurl, vT).x;
  float B = texture(uCurl, vB).x;
  float C = texture(uCurl, vUv).x;
  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force /= length(force) + 0.0001;
  force *= curl * C;
  force.y *= -1.0;
  vec2 velocity = texture(uVelocity, vUv).xy + force * dt;
  velocity.y += buoyancy * texture(uDye, vUv).r * dt;
  outColor = vec4(clamp(velocity, -1000.0, 1000.0), 0.0, 1.0);
}`;

const PRESSURE = `${HEAD}
uniform sampler2D uPressure, uDivergence;
void main() {
  float L = texture(uPressure, vL).x;
  float R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x;
  float B = texture(uPressure, vB).x;
  float div = texture(uDivergence, vUv).x;
  outColor = vec4((L + R + B + T - div) * 0.25, 0.0, 0.0, 1.0);
}`;

const GRADIENT = `${HEAD}
uniform sampler2D uPressure, uVelocity;
void main() {
  float L = texture(uPressure, vL).x;
  float R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x;
  float B = texture(uPressure, vB).x;
  vec2 velocity = texture(uVelocity, vUv).xy - vec2(R - L, T - B);
  outColor = vec4(velocity, 0.0, 1.0);
}`;

const SCALE = `${HEAD}
uniform sampler2D uTexture;
uniform float value;
void main() {
  outColor = value * texture(uTexture, vUv);
}`;

/*
 * 농도를 빛이 가려지는 양(Beer–Lambert)으로 바꿔 짙은 곳은 불투명하게, 옅은 곳은 비치게 한다.
 * 농도의 기울기로 왼쪽 위에서 오는 빛의 음영을 넣어 덩어리가 부풀어 보이게 한다.
 */
const DISPLAY = `${HEAD}
uniform sampler2D uDye;
uniform float time;
uniform vec3 tint;
float grain(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}
void main() {
  float d = texture(uDye, vUv).r;
  float dl = texture(uDye, vL).r;
  float dr = texture(uDye, vR).r;
  float dt = texture(uDye, vT).r;
  float db = texture(uDye, vB).r;
  vec2 g = vec2(dr - dl, dt - db);
  float light = clamp(1.0 + dot(g, vec2(-0.6, 0.8)) * 4.0, 0.7, 1.15);
  float opacity = 1.0 - exp(-max(d, 0.0) * 1.6);
  vec3 smoke = tint * light;
  vec3 col = smoke * opacity;
  col += (grain(gl_FragCoord.xy + fract(time) * 91.0) - 0.5) / 255.0;
  outColor = vec4(col, 1.0);
}`;

type Target = {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
  w: number;
  h: number;
};

type Double = { read: Target; write: Target; swap(): void };

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(shader));
    return null;
  }
  return shader;
}

export function Smoke() {
  const glCanvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = glCanvas.current;
    if (!canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false });
    if (!gl) return;
    if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) return;
    gl.getExtension("OES_texture_float_linear");

    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
    if (!vertex) return;

    const shaders: WebGLShader[] = [vertex];
    function program(source: string) {
      const fragment = compile(gl!, gl!.FRAGMENT_SHADER, source);
      if (!fragment) throw new Error("smoke shader");
      shaders.push(fragment);
      const p = gl!.createProgram()!;
      gl!.attachShader(p, vertex!);
      gl!.attachShader(p, fragment);
      gl!.bindAttribLocation(p, 0, "aPos");
      gl!.linkProgram(p);
      const uniforms: Record<string, WebGLUniformLocation | null> = {};
      const count = gl!.getProgramParameter(p, gl!.ACTIVE_UNIFORMS) as number;
      for (let i = 0; i < count; i++) {
        const name = gl!.getActiveUniform(p, i)!.name;
        uniforms[name] = gl!.getUniformLocation(p, name);
      }
      return { p, u: uniforms };
    }

    function createPrograms() {
      return {
        splat: program(SPLAT),
        advect: program(ADVECT),
        divergence: program(DIVERGENCE),
        curl: program(CURL_SHADER),
        forces: program(FORCES),
        pressure: program(PRESSURE),
        gradient: program(GRADIENT),
        scale: program(SCALE),
        display: program(DISPLAY),
      };
    }
    let programs: ReturnType<typeof createPrograms>;
    try {
      programs = createPrograms();
    } catch {
      return;
    }

    // 화면 전체를 덮는 사각형
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(0);

    const targets: Target[] = [];
    function target(w: number, h: number, internal: number, format: number): Target {
      const tex = gl!.createTexture()!;
      gl!.bindTexture(gl!.TEXTURE_2D, tex);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
      gl!.texImage2D(gl!.TEXTURE_2D, 0, internal, w, h, 0, format, gl!.HALF_FLOAT, null);
      const fbo = gl!.createFramebuffer()!;
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, fbo);
      gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, tex, 0);
      gl!.viewport(0, 0, w, h);
      gl!.clearColor(0, 0, 0, 1);
      gl!.clear(gl!.COLOR_BUFFER_BIT);
      const t = { tex, fbo, w, h };
      targets.push(t);
      return t;
    }
    function double(w: number, h: number, internal: number, format: number): Double {
      const pair = { read: target(w, h, internal, format), write: target(w, h, internal, format) };
      return {
        get read() {
          return pair.read;
        },
        get write() {
          return pair.write;
        },
        swap() {
          [pair.read, pair.write] = [pair.write, pair.read];
        },
      };
    }

    function size(res: number) {
      const aspect = window.innerWidth / window.innerHeight;
      return aspect >= 1
        ? { w: Math.round(res * aspect), h: res }
        : { w: res, h: Math.round(res / aspect) };
    }

    const sim = size(SIM_RES);
    const dyeSize = size(Math.min(DYE_RES, Math.max(window.innerWidth, window.innerHeight)));
    const velocity = double(sim.w, sim.h, gl.RG16F, gl.RG);
    const dye = double(dyeSize.w, dyeSize.h, gl.R16F, gl.RED);
    const pressure = double(sim.w, sim.h, gl.R16F, gl.RED);
    const divergence = target(sim.w, sim.h, gl.R16F, gl.RED);
    const curl = target(sim.w, sim.h, gl.R16F, gl.RED);
    const simTexel = [1 / sim.w, 1 / sim.h] as const;
    const dyeTexel = [1 / dyeSize.w, 1 / dyeSize.h] as const;

    type Prog = (typeof programs)[keyof typeof programs];
    function activate(prog: Prog, texel: readonly [number, number]) {
      gl!.useProgram(prog.p);
      gl!.uniform2f(prog.u.texel, texel[0], texel[1]);
      return prog.u;
    }
    let unit = 0;
    function bind(location: WebGLUniformLocation | null, t: Target) {
      gl!.activeTexture(gl!.TEXTURE0 + unit);
      gl!.bindTexture(gl!.TEXTURE_2D, t.tex);
      gl!.uniform1i(location, unit);
      unit++;
    }
    function blit(t: Target | null) {
      if (t) {
        gl!.viewport(0, 0, t.w, t.h);
        gl!.bindFramebuffer(gl!.FRAMEBUFFER, t.fbo);
      } else {
        gl!.viewport(0, 0, gl!.drawingBufferWidth, gl!.drawingBufferHeight);
        gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
      }
      gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
      unit = 0;
    }

    function splat(x: number, y: number, vx: number, vy: number, amount: number, radius: number) {
      const aspect = window.innerWidth / window.innerHeight;
      let u = activate(programs.splat, simTexel);
      bind(u.uTarget, velocity.read);
      gl!.uniform1f(u.aspect, aspect);
      gl!.uniform2f(u.point, x, y);
      gl!.uniform3f(u.color, vx, vy, 0);
      gl!.uniform1f(u.radius, radius);
      blit(velocity.write);
      velocity.swap();

      u = activate(programs.splat, dyeTexel);
      bind(u.uTarget, dye.read);
      gl!.uniform1f(u.aspect, aspect);
      gl!.uniform2f(u.point, x, y);
      gl!.uniform3f(u.color, amount, 0, 0);
      gl!.uniform1f(u.radius, radius);
      blit(dye.write);
      dye.swap();
    }

    function step(dt: number) {
      let u = activate(programs.curl, simTexel);
      bind(u.uVelocity, velocity.read);
      blit(curl);

      u = activate(programs.forces, simTexel);
      bind(u.uVelocity, velocity.read);
      bind(u.uCurl, curl);
      bind(u.uDye, dye.read);
      gl!.uniform1f(u.curl, CURL);
      gl!.uniform1f(u.buoyancy, BUOYANCY);
      gl!.uniform1f(u.dt, dt);
      blit(velocity.write);
      velocity.swap();

      u = activate(programs.divergence, simTexel);
      bind(u.uVelocity, velocity.read);
      blit(divergence);

      u = activate(programs.scale, simTexel);
      bind(u.uTexture, pressure.read);
      gl!.uniform1f(u.value, 0.8);
      blit(pressure.write);
      pressure.swap();

      for (let i = 0; i < PRESSURE_ITERATIONS; i++) {
        u = activate(programs.pressure, simTexel);
        bind(u.uPressure, pressure.read);
        bind(u.uDivergence, divergence);
        blit(pressure.write);
        pressure.swap();
      }

      u = activate(programs.gradient, simTexel);
      bind(u.uPressure, pressure.read);
      bind(u.uVelocity, velocity.read);
      blit(velocity.write);
      velocity.swap();

      u = activate(programs.advect, simTexel);
      bind(u.uVelocity, velocity.read);
      bind(u.uSource, velocity.read);
      gl!.uniform2f(u.simTexel, simTexel[0], simTexel[1]);
      gl!.uniform1f(u.dt, dt);
      gl!.uniform1f(u.dissipation, VELOCITY_DISSIPATION);
      gl!.uniform1f(u.diffuse, 0);
      blit(velocity.write);
      velocity.swap();

      u = activate(programs.advect, dyeTexel);
      bind(u.uVelocity, velocity.read);
      bind(u.uSource, dye.read);
      gl!.uniform2f(u.simTexel, simTexel[0], simTexel[1]);
      gl!.uniform1f(u.dt, dt);
      gl!.uniform1f(u.dissipation, DYE_DISSIPATION);
      gl!.uniform1f(u.diffuse, 0.3);
      blit(dye.write);
      dye.swap();
    }

    function render(time: number) {
      const w = Math.round(canvas!.clientWidth);
      const h = Math.round(canvas!.clientHeight);
      if (canvas!.width !== w || canvas!.height !== h) {
        canvas!.width = w;
        canvas!.height = h;
      }
      const u = activate(programs.display, dyeTexel);
      bind(u.uDye, dye.read);
      gl!.uniform1f(u.time, time);
      gl!.uniform3f(u.tint, ...rgb(SMOKE_COLOR));
      blit(null);
    }

    // 누르고 있는 손가락이나 마우스. 속도는 포인터 이벤트에서 재서 매끄럽게 다듬는다.
    // 화면을 그리는 박자와 마우스 이벤트의 박자가 달라서, 프레임마다 이동량을 재면
    // 이벤트가 안 온 프레임은 0이 되어 연기가 따라오다 말다 한다.
    const pointer = { down: false, id: -1, x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, t: 0 };
    function release() {
      pointer.down = false;
      pointer.id = -1;
      pointer.vx = pointer.vy = 0;
    }
    function onDown(event: PointerEvent) {
      if (event.button !== 0 || pointer.down) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("a, button, input, textarea, [contenteditable]")) return;
      // 마우스로 끌 때 글자 선택이나 끌어 옮기기가 시작되면 포인터가 취소되므로 막는다
      if (event.pointerType === "mouse") event.preventDefault();
      // 창 밖이나 다른 요소 위로 나가도 이벤트가 계속 오도록 붙잡는다
      try {
        target?.setPointerCapture(event.pointerId);
      } catch {}
      pointer.down = true;
      pointer.id = event.pointerId;
      pointer.x = pointer.px = event.clientX;
      pointer.y = pointer.py = event.clientY;
      pointer.vx = pointer.vy = 0;
      pointer.t = event.timeStamp;
    }
    function onMove(event: PointerEvent) {
      if (pointer.down && event.pointerId !== pointer.id) return;
      // 놓는 순간을 놓쳤으면(창 밖에서 뗀 경우 등) 여기서 멈춘다
      if (pointer.down && event.pointerType === "mouse" && (event.buttons & 1) === 0) release();
      const elapsed = Math.max(4, event.timeStamp - pointer.t) / 1000;
      const blend = Math.min(1, elapsed / 0.05);
      pointer.vx += ((event.clientX - pointer.x) / elapsed - pointer.vx) * blend;
      pointer.vy += ((event.clientY - pointer.y) / elapsed - pointer.vy) * blend;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.t = event.timeStamp;
    }
    function onUp(event: Event) {
      if (event instanceof PointerEvent && event.pointerId !== pointer.id) return;
      release();
    }
    function blockNative(event: Event) {
      if (pointer.down) event.preventDefault();
    }

    function spray(dt: number) {
      const W = window.innerWidth;
      const H = window.innerHeight;
      // 멈춰 있으면 속도가 금방 0으로 가라앉는다
      const settle = Math.exp(-dt / 0.08);
      pointer.vx *= settle;
      pointer.vy *= settle;
      const followX = (pointer.vx / W) * SPRAY_FOLLOW;
      const followY = (-pointer.vy / H) * SPRAY_FOLLOW;
      // 빠르게 끌어도 끊기지 않게 지나간 길을 따라 여러 번 뿌린다
      const steps = Math.min(8, 1 + Math.floor(Math.hypot(pointer.x - pointer.px, pointer.y - pointer.py) / 14));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const x = (pointer.px + (pointer.x - pointer.px) * t) / W;
        const y = 1 - (pointer.py + (pointer.y - pointer.py) * t) / H;
        const angle = Math.random() * Math.PI * 2;
        const burst = SPRAY_BURST * (0.5 + Math.random());
        splat(
          x,
          y,
          followX + Math.cos(angle) * burst,
          followY + Math.sin(angle) * burst,
          (SPRAY_DYE / steps) * (0.7 + Math.random() * 0.6) * (dt * 60),
          SPRAY_RADIUS * (0.7 + Math.random() * 0.8),
        );
      }
      pointer.px = pointer.x;
      pointer.py = pointer.y;
    }

    // 아무도 건드리지 않아도 옅은 연기가 이따금 피어오른다.
    // 바닥에서 솟거나, 양옆에서 밀려 들어오거나, 화면 가운데 어딘가에서 천천히 번진다.
    let nextAmbient = 0;
    function ambient(now: number) {
      if (now < nextAmbient) return;
      nextAmbient = now + 450 + Math.random() * 700;
      const pick = Math.random();
      // [x, y, vx, vy, 퍼짐, 짙기 배율, 크기 배율]
      let source: [number, number, number, number, number, number, number];
      if (pick < 0.4) {
        // 바닥에서 위로
        source = [0.05 + Math.random() * 0.9, -0.02, 0, 90 + Math.random() * 140, 0.06, 1, 1];
      } else if (pick < 0.75) {
        // 왼쪽이나 오른쪽 가장자리에서 안쪽으로
        const side = Math.random() < 0.5 ? -1 : 1;
        const x = side < 0 ? -0.02 : 1.02;
        source = [x, 0.1 + Math.random() * 0.8, -side * (110 + Math.random() * 120), 10 + Math.random() * 40, 0.06, 0.9, 1];
      } else {
        // 화면 가운데 어딘가에서 조용히 번진다
        const angle = Math.random() * Math.PI * 2;
        const speed = 20 + Math.random() * 40;
        source = [0.1 + Math.random() * 0.8, 0.15 + Math.random() * 0.75, Math.cos(angle) * speed, Math.sin(angle) * speed, 0.1, 0.55, 1.6];
      }
      const [x, y, vx, vy, spread, dye, size] = source;
      for (let i = 0; i < 3; i++) {
        splat(
          x + (Math.random() - 0.5) * spread,
          y + (Math.random() - 0.5) * spread * 0.6,
          vx + (Math.random() - 0.5) * 120,
          vy + (Math.random() - 0.5) * 60,
          AMBIENT_DYE * dye * (0.6 + Math.random() * 0.8),
          (0.01 + Math.random() * 0.012) * size,
        );
      }
    }

    // 첫 화면부터 연기가 어느 정도 퍼져 있도록 미리 몇 초 돌려 둔다
    for (let i = 0; i < 150; i++) {
      ambient(i * 16);
      step(1 / 60);
    }
    nextAmbient = 0;

    let frame = 0;
    let last = performance.now();
    function loop(now: number) {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      ambient(now);
      if (pointer.down) spray(dt);
      step(dt);
      render(now / 1000);
      frame = requestAnimationFrame(loop);
    }
    frame = requestAnimationFrame(loop);

    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("lostpointercapture", onUp);
    window.addEventListener("blur", release);
    window.addEventListener("selectstart", blockNative);
    window.addEventListener("dragstart", blockNative);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("lostpointercapture", onUp);
      window.removeEventListener("blur", release);
      window.removeEventListener("selectstart", blockNative);
      window.removeEventListener("dragstart", blockNative);
      for (const t of targets) {
        gl.deleteTexture(t.tex);
        gl.deleteFramebuffer(t.fbo);
      }
      for (const prog of Object.values(programs)) gl.deleteProgram(prog.p);
      for (const s of shaders) gl.deleteShader(s);
      gl.deleteBuffer(quad);
    };
  }, []);

  return <canvas ref={glCanvas} aria-hidden className="pointer-events-none fixed inset-0 h-full w-full" />;
}
