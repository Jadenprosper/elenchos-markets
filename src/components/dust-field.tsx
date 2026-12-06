"use client";

import { useEffect, useRef } from "react";

type Mote = {
  x: number;
  y: number;
  depth: number;
  r: number;
  vy: number;
  sway: number;
  phase: number;
  alpha: number;
  color: string;
  soft: boolean;
};

const COLORS = ["#E7C27A", "#CEA958", "#E8A06A", "#C4622D", "#F3E6D0"];

function makeMote(width: number, height: number, i: number): Mote {
  const depth = i % 7 === 0 ? 0.15 : i % 3 === 0 ? 0.45 : 0.8;
  const soft = depth < 0.55;
  return {
    x: Math.random() * width,
    y: Math.random() * height,
    depth,
    r: soft ? 5 + Math.random() * 14 : 1.1 + Math.random() * 2.4,
    vy: (soft ? 70 : 36) + Math.random() * (soft ? 90 : 50),
    sway: 14 + Math.random() * 36,
    phase: Math.random() * Math.PI * 2,
    alpha: soft ? 0.28 + Math.random() * 0.32 : 0.45 + Math.random() * 0.4,
    color: COLORS[i % COLORS.length],
    soft,
  };
}

export function DustField() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduce = motion.matches === true;
    let running = true;
    let raf = 0;
    const motes: Mote[] = [];
    const pointer = { x: 0, y: 0 };
    const parallax = { x: 0, y: 0 };
    let scrollY = window.scrollY;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const count = window.innerWidth < 720 ? 90 : 170;
    for (let i = 0; i < count; i += 1) motes.push(makeMote(window.innerWidth, window.innerHeight, i));
    motes.sort((a, b) => b.depth - a.depth);

    const drawBeams = (width: number, height: number, time: number) => {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const originX = width * 0.78 + parallax.x * 24;
      const originY = height * -0.02;
      for (let i = 0; i < 4; i += 1) {
        const sway = reduce ? 0 : Math.sin(time / 5000 + i) * 0.05;
        const angle = -1.05 + i * 0.22 + sway;
        ctx.save();
        ctx.translate(originX, originY);
        ctx.rotate(angle);
        const grad = ctx.createLinearGradient(0, 0, 90, height * 1.15);
        grad.addColorStop(0, "rgba(243, 214, 150, 0.20)");
        grad.addColorStop(0.28, "rgba(196, 98, 45, 0.06)");
        grad.addColorStop(0.7, "rgba(196, 98, 45, 0)");
        grad.addColorStop(1, "rgba(196, 98, 45, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(70 + i * 18, height);
        ctx.lineTo(-36 - i * 6, height);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      const glow = ctx.createRadialGradient(originX, 20, 10, originX, height * 0.35, width * 0.7);
      glow.addColorStop(0, "rgba(206, 169, 88, 0.18)");
      glow.addColorStop(0.55, "rgba(206, 169, 88, 0.04)");
      glow.addColorStop(1, "rgba(206, 169, 88, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    };

    const draw = (time: number) => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const dt = reduce ? 0 : 1 / 60;
      parallax.x += (pointer.x - parallax.x) * 0.06;
      parallax.y += (pointer.y - parallax.y) * 0.06;
      ctx.clearRect(0, 0, width, height);
      drawBeams(width, height, time);

      for (const mote of motes) {
        if (!reduce) {
          mote.y -= mote.vy * dt * (1.4 - mote.depth);
          mote.x += Math.sin(time / 1400 + mote.phase) * mote.sway * dt;
          if (mote.y < -20) {
            mote.y = height + 16;
            mote.x = Math.random() * width;
          }
          if (mote.x < -24) mote.x = width + 16;
          if (mote.x > width + 24) mote.x = -16;
        }
        const shift = (1 - mote.depth) * 36;
        const x = mote.x + parallax.x * shift + scrollY * (1 - mote.depth) * 0.04;
        const y = mote.y + parallax.y * shift * 0.45;
        const twinkle = reduce ? 1 : 0.75 + 0.25 * Math.sin(time / 800 + mote.phase);
        ctx.globalAlpha = mote.alpha * twinkle;
        if (mote.soft) {
          const grad = ctx.createRadialGradient(x, y, 0, x, y, mote.r);
          grad.addColorStop(0, mote.color);
          grad.addColorStop(1, "rgba(196, 98, 45, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(x, y, mote.r, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = mote.color;
          ctx.beginPath();
          ctx.arc(x, y, mote.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      if (running && !reduce) raf = requestAnimationFrame(draw);
    };

    draw(0);
    const onResize = () => resize();
    const onScroll = () => {
      scrollY = window.scrollY;
    };
    const onMove = (event: MouseEvent) => {
      pointer.x = event.clientX / window.innerWidth - 0.5;
      pointer.y = event.clientY / window.innerHeight - 0.5;
    };
    const onMotion = () => {
      reduce = motion.matches === true;
      if (!reduce && running) raf = requestAnimationFrame(draw);
    };
    const onVis = () => {
      running = document.visibilityState !== "hidden";
      if (running && !reduce) raf = requestAnimationFrame(draw);
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("mousemove", onMove, { passive: true });
    document.addEventListener("visibilitychange", onVis);
    motion.addEventListener("change", onMotion);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("visibilitychange", onVis);
      motion.removeEventListener("change", onMotion);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="dust-canvas" />;
}
