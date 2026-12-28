import { Vector3 } from "three";
import type { Camera, Group } from "three";
import type { Effects } from "./score";

const points = [
  { id: "L", point: [-0.465, 0.2, 1.325], lane: 180, reference: 365, label: "OPTIC / 03" },
  { id: "F", point: [0, 0.772, 1.498], lane: 908, reference: 624, label: "VECTOR / 01" },
  { id: "C", point: [0, -1.018, 1.55], lane: 908, reference: 657, label: "" },
] as const;

interface Anchor {
  id: string;
  x: number;
  y: number;
}

type Context = CanvasRenderingContext2D;

const ease = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));

  return t * t * (3 - 2 * t);
};

const leader = (ctx: Context, x: number, y: number, distance: number) => {
  const direction = Math.sign(distance);
  ctx.beginPath();
  ctx.moveTo(x + 1, y - 6);
  ctx.lineTo(x - 6, y - 6);
  ctx.lineTo(x - 6, y + 1);
  ctx.moveTo(x - 1, y + 6);
  ctx.lineTo(x + 6, y + 6);
  ctx.lineTo(x + 6, y - 1);
  ctx.moveTo(x + direction * 10, y);
  ctx.lineTo(x + distance, y);
  ctx.moveTo(x + distance, y - 3);
  ctx.lineTo(x + distance, y + 3);
  ctx.stroke();
};

const crosshair = (ctx: Context, x: number, y: number, negative: number) => {
  ctx.fillStyle = negative < 0.55 ? "#ff639f" : "#a00046";
  ctx.fillRect(x - 3, y - 1, 6, 2);
  ctx.fillRect(x - 1, y - 3, 2, 6);
};

const annotate = (ctx: Context, anchor: Anchor, i: number, s: Effects) => {
  const slot = points[i];
  const u = s.phase;
  const reveal = ease(0.06 + i * 0.055, 0.21 + i * 0.055, u) * (1 - ease(0.79, 0.98, u));

  if (reveal <= 0) {
    return;
  }

  const sign = slot.id === "L" ? -1 : 1;
  const x = slot.lane + Math.max(-12, Math.min(12, (anchor.x - slot.reference) * 0.045));
  const y = Math.max(125, Math.min(940, anchor.y + 5 * Math.sin(2 * Math.PI * u + i * 1.6)));
  const length = 25 + 7 * Math.sin(2 * Math.PI * u + i);
  ctx.save();
  ctx.globalAlpha *= reveal;
  leader(ctx, x, y, sign * (13 + length * reveal));

  if (Math.sin(2 * Math.PI * u * 3 + i * 2.1) > -0.82) {
    crosshair(ctx, x + sign * 19, y - 13, s.negative);
  }

  if (slot.label && reveal > 0.55) {
    ctx.globalAlpha *= ease(0.55, 0.9, reveal);
    ctx.textAlign = sign < 0 ? "right" : "left";
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fillText(slot.label, x + sign * 15, y + 17);
  }

  ctx.restore();
};

const reticles = (ctx: Context, anchors: Anchor[], s: Effects) => {
  if (s.glass > 0.02 || s.burn > 0.01) {
    ctx.save();
    ctx.globalAlpha = 0.72 * Math.max(s.glass, s.burn);
    ctx.strokeStyle = "#e2f5ff";
    ctx.lineWidth = 1;

    for (const { x, y, id } of anchors) {
      const r = id === "C" ? 12 : 19;
      ctx.strokeRect(x - r, y - r, 2 * r, 2 * r);
      ctx.fillStyle = "#ff5a9a";
      ctx.fillRect(x - 2, y - 2, 4, 4);
      ctx.setLineDash([2, 5]);
      ctx.beginPath();
      ctx.moveTo(x - r, y - r);
      ctx.lineTo(x - r - 44, y - r - 38);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }
};

export const drawTracers = (ctx: Context, head: Group, view: Camera, s: Effects): void => {
  const pt = new Vector3();

  const anchors = points.map(({ point, id }) => {
    pt.fromArray(point).applyMatrix4(head.matrixWorld).project(view);

    return { id, x: 540 + 540 * pt.x, y: 540 - 540 * pt.y };
  });

  ctx.clearRect(0, 0, 1080, 1080);
  ctx.save();
  ctx.globalAlpha = 0.9 * (1 - 0.83 * s.acid);
  ctx.lineWidth = 1.6;
  const ink = Math.round(240 - 218 * s.negative);
  ctx.strokeStyle = `rgb(${ink},${ink},${ink})`;
  ctx.font = "14px monospace";
  ctx.textBaseline = "middle";

  for (const [index, anchor] of anchors.entries()) {
    annotate(ctx, anchor, index, s);
  }

  ctx.restore();
  reticles(ctx, anchors, s);
};
