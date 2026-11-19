export const RELAY_GATE_AT = 3490;

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const ease = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};
const rgba = (color: string, opacity: number) => `rgba(${color},${clamp(opacity)})`;

type PortalImages = { gateRim?: HTMLImageElement; gateCurrent?: HTMLImageElement };

function drawCurrent(
  ctx: CanvasRenderingContext2D,
  time: number,
  width: number,
  height: number,
  alpha: number,
  texture?: HTMLImageElement,
) {
  ctx.save();
  ctx.translate(0, -height * 0.51);
  const rx = width * 0.382;
  const ry = height * 0.453;
  ctx.beginPath();
  ctx.moveTo(0, -ry);
  ctx.bezierCurveTo(-rx * 0.6, -ry, -rx, -ry * 0.44, -rx, 0);
  ctx.bezierCurveTo(-rx, ry * 0.56, -rx * 0.68, ry * 0.85, -rx * 0.03, ry);
  ctx.bezierCurveTo(rx * 0.63, ry * 0.91, rx, ry * 0.51, rx, 0);
  ctx.bezierCurveTo(rx, -ry * 0.53, rx * 0.5, -ry * 0.97, 0, -ry);
  ctx.closePath();
  ctx.clip();

  // 문 너머의 먹빛 바탕과 그 위로 흐르는 안개를 서로 다른 속도로 합성한다.
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = alpha;
  const ink = ctx.createLinearGradient(0, -ry, 0, ry);
  ink.addColorStop(0, "#0e0827");
  ink.addColorStop(0.55, "#241243");
  ink.addColorStop(1, "#15132f");
  ctx.fillStyle = ink;
  ctx.fillRect(-rx, -ry, rx * 2, ry * 2);
  if (texture) {
    const drift = Math.sin(time / 430);
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = alpha * 0.79;
    ctx.save();
    ctx.translate(drift * rx * 0.27, -ry * 0.11 + Math.cos(time / 520) * ry * 0.22);
    ctx.rotate(time * 0.00068);
    ctx.drawImage(texture, -rx * 1.62, -ry * 1.34, rx * 3.24, ry * 2.68);
    ctx.restore();
    ctx.globalAlpha = alpha * 0.28;
    ctx.scale(-1, 1);
    ctx.drawImage(texture, -rx * 1.23, -ry * 1.44 - drift * 9, rx * 2.46, ry * 2.88);
  }
  ctx.restore();
}

function drawThreshold(ctx: CanvasRenderingContext2D, age: number, width: number, alpha: number) {
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (const delay of [244, 390]) {
    const t = clamp((age - delay) / 640);
    if (!t || t === 1) continue;
    const radius = width * (0.32 + ease(t) * 0.52);
    ctx.beginPath();
    ctx.ellipse(0, 1, radius, 1.9 + radius * 0.076, 0, Math.PI * 0.05, Math.PI * 1.95);
    ctx.strokeStyle = rgba(delay === 244 ? "246,198,127" : "171,139,243", alpha * Math.sin(t * Math.PI) * 0.72);
    ctx.lineWidth = delay === 244 ? 1.15 : 0.72;
    ctx.stroke();
  }

  for (let i = 0; i < 30; i++) {
    const t = ((age + i * 73) % 1390) / 1390;
    const orbit = age * (i % 2 ? 0.0018 : -0.0013) + i * 2.399;
    const radius = width * (0.24 + (i % 6) * 0.066 + 0.12 * t);
    const x = Math.cos(orbit) * radius;
    const y = -t * (48 + (i % 7) * 15);
    const life = Math.sin(t * Math.PI) * alpha * (i % 4 === 0 ? 0.83 : 0.46);
    const size = i % 5 === 0 ? 1.45 : 0.78;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(orbit * 0.47);
    ctx.fillStyle = rgba(i % 3 ? "214,159,255" : "255,213,147", life);
    ctx.fillRect(-size / 2, -size, size, size * 2.1);
    ctx.restore();
  }
  ctx.restore();
}

export function drawRelayPortal(ctx: CanvasRenderingContext2D, time: number, { gateRim, gateCurrent }: PortalImages) {
  const age = time - RELAY_GATE_AT;
  if (age <= 0 || age >= 1320) return;
  const trace = ease(age / 235);
  const opening = ease((age - 130) / 470);
  const closing = ease((age - 840) / 470);
  const opacity = 1 - closing;
  const breath = Math.sin(age / 186) * 1.7 * opening;
  const height = 112 + breath;
  const aspect = gateRim ? gateRim.naturalWidth / gateRim.naturalHeight : 0.6;
  const width = height * aspect * (0.16 + opening * 0.84) * (1 - closing * 0.82);

  ctx.save();
  ctx.translate(8, -2);
  ctx.globalCompositeOperation = "screen";
  const halo = ctx.createRadialGradient(0, -48, 0, 0, -48, 110 + opening * 26);
  halo.addColorStop(0, rgba("133,79,247", opacity * trace * (0.25 + opening * 0.16)));
  halo.addColorStop(0.47, rgba("81,69,198", opacity * trace * 0.18));
  halo.addColorStop(1, "transparent");
  ctx.fillStyle = halo;
  ctx.fillRect(-139, -189, 278, 263);

  if (opening > 0) {
    drawCurrent(ctx, age, width, height, opening * opacity, gateCurrent);
    ctx.globalAlpha = Math.min(1, opening * 1.45) * opacity;
    if (gateRim) {
      ctx.drawImage(gateRim, -width / 2, -height, width, height);
      const pulse = Math.sin(clamp((age - 365) / 470) * Math.PI);
      if (pulse > 0.001) {
        ctx.globalAlpha = pulse * opacity * 0.21;
        const spread = 1 + pulse * 0.09;
        ctx.drawImage(gateRim, -width * spread / 2, -height * spread, width * spread, height * spread);
      }
    } else {
      ctx.beginPath();
      ctx.ellipse(0, -height / 2, width * 0.44, height * 0.48, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "#d5acff";
      ctx.lineWidth = 1.35;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    drawThreshold(ctx, age, height * 0.72, opening * opacity);
  }

  // 처음에는 아래에서 위로 검흔 하나가 올라가고, 벌어질 때 가는 빛만 남는다.
  const seam = opacity * trace * (1 - opening);
  if (seam > 0) {
    ctx.beginPath();
    ctx.moveTo(2, -1);
    ctx.quadraticCurveTo(-5 * trace, -height * trace * 0.47, 1, -height * trace * 0.99);
    ctx.strokeStyle = rgba("241,222,255", seam);
    ctx.lineWidth = 0.9 + seam * 1.15;
    ctx.shadowColor = "#b06dff";
    ctx.shadowBlur = 14 * seam;
    ctx.stroke();
  }
  ctx.restore();
}
