"use client";

import { useEffect, useRef, useMemo } from "react";
import type { WeatherKind } from "@/lib/weather";

type EffectMode = "rain" | "snow" | "cold" | "hot" | "sunny" | null;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  opacity: number;
  color: string;
  angle: number;
  speed: number;
}

const TINT_CLASSES: Record<Exclude<EffectMode, null>, string> = {
  rain: "fixed inset-0 -z-10 pointer-events-none bg-slate-900/30",
  snow: "fixed inset-0 -z-10 pointer-events-none bg-white/10",
  cold: "fixed inset-0 -z-10 pointer-events-none bg-blue-900/25",
  hot: "fixed inset-0 -z-10 pointer-events-none bg-orange-900/15",
  sunny: "fixed inset-0 -z-10 pointer-events-none bg-amber-900/5",
};

function deriveMode(
  kind: WeatherKind,
  tempC: number | null,
  feelsLikeC: number | null,
  isDay: boolean,
): EffectMode {
  const feels = feelsLikeC ?? tempC;
  if (
    kind === "rain" ||
    kind === "drizzle" ||
    kind === "sleet" ||
    kind === "thunder"
  ) {
    return "rain";
  }
  if (kind === "snow") return "snow";
  if (feels != null && feels <= 8) return "cold";
  if (feels != null && feels >= 30) return "hot";
  if ((kind === "clear" || kind === "partly") && isDay) return "sunny";
  return null;
}

function rand(min: number, max: number): number {
  return Math.random() * (max - min) + min;
}

function initRain(count: number, w: number, h: number): Particle[] {
  const particles: Particle[] = [];
  for (let i = 0; i < count; i++) {
    particles.push({
      x: rand(0, w),
      y: rand(-h * 2, 0),
      vx: rand(-1.5, 1.5),
      vy: rand(6, 14),
      size: rand(1, 1.5),
      life: 0,
      maxLife: 1,
      opacity: rand(0.35, 0.65),
      color: "rgba(174, 194, 224,",
      angle: 0,
      speed: 0,
    });
  }
  return particles;
}

function updateRain(p: Particle, w: number, h: number): void {
  p.y += p.vy;
  p.x += p.vx;
  if (p.y > h + 20) {
    p.y = rand(-40, 0);
    p.x = rand(0, w);
  }
  if (p.x < -20) p.x = w + 20;
  if (p.x > w + 20) p.x = -20;
}

function drawRain(p: Particle, ctx: CanvasRenderingContext2D): void {
  const len = p.size * 14;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x - p.vx * 0.4, p.y + len);
  ctx.strokeStyle = `${p.color.slice(0, -1)}, ${p.opacity})`;
  ctx.lineWidth = p.size;
  ctx.lineCap = "round";
  ctx.stroke();
}

function initSnow(count: number, w: number, h: number): Particle[] {
  const particles: Particle[] = [];
  for (let i = 0; i < count; i++) {
    particles.push({
      x: rand(0, w),
      y: rand(-h * 1.5, 0),
      vx: 0,
      vy: rand(0.4, 1.4),
      size: rand(1.5, 3),
      life: 0,
      maxLife: 1,
      opacity: rand(0.5, 0.9),
      color: "rgba(255, 255, 255,",
      angle: rand(0, Math.PI * 2),
      speed: rand(0.015, 0.04),
    });
  }
  return particles;
}

function updateSnow(p: Particle, w: number, h: number, frame: number): void {
  p.y += p.vy;
  p.x += Math.sin(frame * p.speed + p.angle) * 0.8;
  if (p.y > h + 10) {
    p.y = rand(-40, 0);
    p.x = rand(0, w);
  }
}

function drawSnow(p: Particle, ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
  ctx.fillStyle = `${p.color.slice(0, -1)}, ${p.opacity})`;
  ctx.fill();
}

function initDrift(count: number, w: number, h: number, rise: boolean): Particle[] {
  const particles: Particle[] = [];
  for (let i = 0; i < count; i++) {
    particles.push({
      x: rand(0, w),
      y: rise ? rand(h * 0.6, h) : rand(0, h),
      vx: rand(-0.4, 0.4),
      vy: rise ? rand(-1.2, -0.3) : rand(0.1, 0.6),
      size: rand(1, 2.5),
      life: 0,
      maxLife: 1,
      opacity: rand(0.15, 0.45),
      color: "rgba(255, 255, 255,",
      angle: rand(0, Math.PI * 2),
      speed: rand(0.01, 0.03),
    });
  }
  return particles;
}

function updateDrift(p: Particle, w: number, h: number, frame: number, rise: boolean): void {
  p.y += p.vy;
  p.x += Math.sin(frame * p.speed + p.angle) * 0.6 + p.vx;
  if (rise) {
    if (p.y < -10) {
      p.y = h + 10;
      p.x = rand(0, w);
    }
  } else {
    if (p.y > h + 10) p.y = -10;
    if (p.x < -10) p.x = w + 10;
    if (p.x > w + 10) p.x = -10;
  }
}

function drawDrift(p: Particle, ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
  ctx.fillStyle = `${p.color.slice(0, -1)}, ${p.opacity})`;
  ctx.fill();
}

function drawSunFlare(ctx: CanvasRenderingContext2D, w: number, h: number, frame: number): void {
  const cx = w * 0.14;
  const cy = h * 0.13;
  const pulse = 1 + Math.sin(frame * 0.03) * 0.06;

  // Lens glow
  const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 140 * pulse);
  grad.addColorStop(0, "rgba(255, 244, 200, 0.55)");
  grad.addColorStop(0.22, "rgba(255, 205, 110, 0.25)");
  grad.addColorStop(0.5, "rgba(255, 160, 60, 0.08)");
  grad.addColorStop(1, "rgba(255, 160, 60, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(cx - 200, cy - 200, 400, 400);

  // Rays
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = "rgba(255, 215, 120, 0.6)";
  ctx.lineWidth = 1.5;
  ctx.lineCap = "round";
  const rayCount = 10;
  const rayLen = 120 * pulse;
  for (let i = 0; i < rayCount; i++) {
    const a = (i / rayCount) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 26, Math.sin(a) * 26);
    ctx.lineTo(Math.cos(a) * rayLen, Math.sin(a) * rayLen);
    ctx.stroke();
  }
  ctx.restore();
}

function initDust(count: number, w: number, h: number): Particle[] {
  const particles: Particle[] = [];
  for (let i = 0; i < count; i++) {
    particles.push({
      x: rand(0, w),
      y: rand(0, h),
      vx: rand(-0.5, 0.5),
      vy: rand(-0.4, 0.4),
      size: rand(0.6, 1.6),
      life: 0,
      maxLife: 1,
      opacity: rand(0.12, 0.35),
      color: "rgba(255, 218, 140,",
      angle: rand(0, Math.PI * 2),
      speed: rand(0.01, 0.025),
    });
  }
  return particles;
}

function updateDust(p: Particle, w: number, h: number, frame: number): void {
  p.x += p.vx + Math.sin(frame * p.speed + p.angle) * 0.3;
  p.y += p.vy + Math.cos(frame * p.speed + p.angle) * 0.2;
  if (p.x < 0) p.x = w;
  if (p.x > w) p.x = 0;
  if (p.y < 0) p.y = h;
  if (p.y > h) p.y = 0;
}

function drawDust(p: Particle, ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
  ctx.fillStyle = `${p.color.slice(0, -1)}, ${p.opacity})`;
  ctx.fill();
}

interface WeatherEffectsProps {
  kind: WeatherKind;
  tempC: number | null;
  feelsLikeC: number | null;
  isDay: boolean;
}

export default function WeatherEffects({
  kind,
  tempC,
  feelsLikeC,
  isDay,
}: WeatherEffectsProps) {
  const mode = useMemo(
    () => deriveMode(kind, tempC, feelsLikeC, isDay),
    [kind, tempC, feelsLikeC, isDay],
  );

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | null>(null);
  const particlesRef = useRef<Particle[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let w = 0;
    let h = 0;
    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    window.addEventListener("resize", resize);
    resize();

    if (reduced || mode === null) {
      ctx.clearRect(0, 0, w, h);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return () => {
        window.removeEventListener("resize", resize);
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
      };
    }

    let frame = 0;
    const rise = mode === "cold";
    particlesRef.current =
      mode === "rain"
        ? initRain(Math.min(140, Math.floor((w * h) / 18000)), w, h)
        : mode === "snow"
          ? initSnow(Math.min(75, Math.floor((w * h) / 26000)), w, h)
          : initDrift(Math.min(42, Math.floor((w * h) / 40000)), w, h, rise);

    const loop = () => {
      frame++;
      ctx.clearRect(0, 0, w, h);

      if (mode === "rain") {
        for (const p of particlesRef.current) {
          updateRain(p, w, h);
          drawRain(p, ctx);
        }
      } else if (mode === "snow") {
        for (const p of particlesRef.current) {
          updateSnow(p, w, h, frame);
          drawSnow(p, ctx);
        }
      } else if (mode === "cold" || mode === "hot") {
        const color =
          mode === "cold"
            ? "rgba(190, 215, 255,"
            : "rgba(255, 130, 60,";
        for (const p of particlesRef.current) {
          updateDrift(p, w, h, frame, rise);
          p.color = color;
          drawDrift(p, ctx);
        }
      } else if (mode === "sunny") {
        drawSunFlare(ctx, w, h, frame);
        for (const p of particlesRef.current) {
          updateDust(p, w, h, frame);
          drawDust(p, ctx);
        }
      }

      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);

    return () => {
      window.removeEventListener("resize", resize);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [mode]);

  if (mode === null) return null;

  return (
    <>
      <div className={TINT_CLASSES[mode]} aria-hidden="true" />
      <canvas ref={canvasRef} className="fixed inset-0 -z-10 pointer-events-none" aria-hidden="true" />
    </>
  );
}
