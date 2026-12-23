"use client";

import { useEffect, useRef, useSyncExternalStore, useCallback } from "react";

const emptySubscribe = () => () => {};

interface Particle {
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
  alpha: number;
  targetAlpha: number;
  colorType: 0 | 1 | 2;
  pulseSpeed: number;
}

interface WaveLayer {
  amplitude: number;
  frequency: number;
  speed: number;
  phase: number;
  yOffset: number;
  height: number;
  strokeWidth: number;
}

const DARK_GLOWS = [
  "rgba(6, 182, 212, 0.14)",
  "rgba(99, 102, 241, 0.12)",
  "rgba(56, 189, 248, 0.11)",
  "rgba(168, 85, 247, 0.10)",
] as const;

const DARK_STROKES = [
  "rgba(6, 182, 212, 0.42)",
  "rgba(99, 102, 241, 0.38)",
  "rgba(56, 189, 248, 0.34)",
  "rgba(168, 85, 247, 0.32)",
] as const;

const LIGHT_GLOWS = [
  "rgba(14, 116, 144, 0.08)",
  "rgba(79, 70, 229, 0.06)",
  "rgba(2, 132, 199, 0.07)",
  "rgba(14, 116, 144, 0.05)",
] as const;

const LIGHT_STROKES = [
  "rgba(14, 116, 144, 0.24)",
  "rgba(79, 70, 229, 0.18)",
  "rgba(2, 132, 199, 0.20)",
  "rgba(14, 116, 144, 0.16)",
] as const;

const DARK_FILL_STOPS: ReadonlyArray<ReadonlyArray<readonly [number, string]>> = [
  [
    [0, "rgba(6, 182, 212, 0.14)"],
    [0.45, "rgba(20, 184, 166, 0.05)"],
    [1, "rgba(6, 182, 212, 0)"],
  ],
  [
    [0, "rgba(99, 102, 241, 0.11)"],
    [0.5, "rgba(139, 92, 246, 0.04)"],
    [1, "rgba(99, 102, 241, 0)"],
  ],
  [
    [0, "rgba(14, 165, 233, 0.10)"],
    [0.5, "rgba(6, 182, 212, 0.03)"],
    [1, "rgba(14, 165, 233, 0)"],
  ],
  [
    [0, "rgba(168, 85, 247, 0.09)"],
    [0.5, "rgba(99, 102, 241, 0.03)"],
    [1, "rgba(168, 85, 247, 0)"],
  ],
];

const LIGHT_FILL_STOPS: ReadonlyArray<ReadonlyArray<readonly [number, string]>> = [
  [
    [0, "rgba(14, 116, 144, 0.07)"],
    [0.4, "rgba(2, 132, 199, 0.025)"],
    [1, "rgba(14, 116, 144, 0)"],
  ],
  [
    [0, "rgba(79, 70, 229, 0.05)"],
    [0.45, "rgba(99, 102, 241, 0.02)"],
    [1, "rgba(79, 70, 229, 0)"],
  ],
  [
    [0, "rgba(2, 132, 199, 0.055)"],
    [0.45, "rgba(14, 116, 144, 0.02)"],
    [1, "rgba(2, 132, 199, 0)"],
  ],
  [
    [0, "rgba(14, 116, 144, 0.04)"],
    [1, "rgba(14, 116, 144, 0)"],
  ],
];

const DARK_PARTICLE_COLORS = ["rgb(6, 182, 212)", "rgb(165, 180, 252)", "rgb(255, 255, 255)"] as const;
const DARK_PARTICLE_ALPHA_MULT = [0.9, 0.85, 0.75] as const;

const LIGHT_PARTICLE_COLORS = ["rgb(14, 116, 144)", "rgb(79, 70, 229)", "rgb(217, 119, 6)"] as const;
const LIGHT_PARTICLE_ALPHA_MULT = [0.65, 0.55, 0.45] as const;

const FILAMENT_BUCKET_MULTS = [0.25, 0.55, 0.85] as const;

export function LiveBackground({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const mouseRef = useRef({ x: 0.5, y: 0.5, targetX: 0.5, targetY: 0.5 });
  const boundsRef = useRef({ left: 0, top: 0, width: 1200, height: 800 });

  const handleMouseMove = useCallback((e: MouseEvent) => {
    const b = boundsRef.current;
    const x = Math.max(0, Math.min(1, (e.clientX - b.left) / (b.width || 1)));
    const y = Math.max(0, Math.min(1, (e.clientY - b.top) / (b.height || 1)));
    mouseRef.current.targetX = x;
    mouseRef.current.targetY = y;
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionQuery.matches) return;

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, [mounted, handleMouseMove]);

  useEffect(() => {
    if (!mounted) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let animationFrameId = 0;
    let width = window.innerWidth || 1200;
    let height = window.innerHeight || 800;
    let dpr = 1;
    let isDark = document.documentElement.classList.contains("dark");

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let prefersReducedMotion = motionQuery.matches;

    const cachedGradients: Array<CanvasGradient | null> = [null, null, null, null];
    const cachedBaseYs = [Number.NaN, Number.NaN, Number.NaN, Number.NaN];
    let cachedGradientTheme = isDark;

    const invalidateGradients = () => {
      for (let i = 0; i < 4; i++) {
        cachedGradients[i] = null;
        cachedBaseYs[i] = Number.NaN;
      }
    };

    const resize = () => {
      if (!canvas || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = rect.width || window.innerWidth || 1200;
      height = rect.height || window.innerHeight || 800;
      boundsRef.current = {
        left: rect.left,
        top: rect.top,
        width,
        height,
      };
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
      invalidateGradients();
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });

    const particleCount = prefersReducedMotion ? 18 : 34;
    const particles: Particle[] = Array.from({ length: particleCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: 1.1 + Math.random() * 2.0,
      vx: (Math.random() - 0.5) * 0.3,
      vy: -0.15 - Math.random() * 0.38,
      alpha: 0.25 + Math.random() * 0.55,
      targetAlpha: 0.35 + Math.random() * 0.55,
      colorType: Math.floor(Math.random() * 3) as 0 | 1 | 2,
      pulseSpeed: 0.012 + Math.random() * 0.02,
    }));

    const waves: WaveLayer[] = [
      { amplitude: 52, frequency: 0.0018, speed: 0.0007, phase: 0, yOffset: 0.22, height: 300, strokeWidth: 1.6 },
      { amplitude: 70, frequency: 0.0013, speed: 0.00055, phase: Math.PI / 3, yOffset: 0.45, height: 340, strokeWidth: 2.0 },
      { amplitude: 60, frequency: 0.0019, speed: -0.0006, phase: Math.PI / 1.7, yOffset: 0.68, height: 310, strokeWidth: 1.5 },
      { amplitude: 78, frequency: 0.0011, speed: 0.00045, phase: Math.PI / 1.2, yOffset: 0.88, height: 360, strokeWidth: 1.8 },
    ];

    // Preallocated coordinate buckets for batched filament rendering (x1, y1, x2, y2 quads)
    const filamentBuckets: [number[], number[], number[]] = [[], [], []];

    let lastTime = performance.now();
    let isVisible = document.visibilityState === "visible";

    const drawFrame = (dt: number) => {
      const mouse = mouseRef.current;
      if (!prefersReducedMotion) {
        mouse.x += (mouse.targetX - mouse.x) * 0.04;
        mouse.y += (mouse.targetY - mouse.y) * 0.04;
      }

      if (cachedGradientTheme !== isDark) {
        cachedGradientTheme = isDark;
        invalidateGradients();
      }

      ctx.clearRect(0, 0, width, height);

      const glows = isDark ? DARK_GLOWS : LIGHT_GLOWS;
      const strokes = isDark ? DARK_STROKES : LIGHT_STROKES;
      const fillStops = isDark ? DARK_FILL_STOPS : LIGHT_FILL_STOPS;
      const glowMult = isDark ? 3.2 : 3;

      // 1. Draw Neural Wave Ribbons (soft under-stroke instead of expensive shadowBlur)
      for (let i = 0; i < waves.length; i++) {
        const wave = waves[i];
        if (!prefersReducedMotion) {
          wave.phase += wave.speed * dt;
        }

        const baseY =
          height * wave.yOffset +
          (prefersReducedMotion ? 0 : (mouse.y - 0.5) * 36 * (i % 2 === 0 ? 1 : -1));

        ctx.beginPath();
        ctx.moveTo(0, baseY);

        const step = 24;
        const mouseXDelta = prefersReducedMotion ? 0 : (mouse.x - 0.5) * 24;
        for (let x = 0; x <= width + step; x += step) {
          const mouseInfluence = prefersReducedMotion
            ? 0
            : Math.sin((x / width) * Math.PI) * mouseXDelta;
          const y =
            baseY +
            Math.sin(x * wave.frequency + wave.phase) * wave.amplitude +
            Math.cos(x * wave.frequency * 0.55 + wave.phase * 0.75) * (wave.amplitude * 0.45) +
            mouseInfluence;
          ctx.lineTo(x, y);
        }

        // Soft ambient under-stroke (fast GPU path, avoids shadowBlur repaints)
        ctx.strokeStyle = glows[i];
        ctx.lineWidth = wave.strokeWidth * glowMult;
        ctx.stroke();

        ctx.strokeStyle = strokes[i];
        ctx.lineWidth = wave.strokeWidth;
        ctx.stroke();

        // Fill translucent wave body below the wave line
        ctx.lineTo(width, height);
        ctx.lineTo(0, height);
        ctx.closePath();

        const roundedBaseY = Math.round(baseY);
        let fillGradient = cachedGradients[i];
        if (!fillGradient || cachedBaseYs[i] !== roundedBaseY) {
          fillGradient = ctx.createLinearGradient(0, roundedBaseY - wave.amplitude, 0, roundedBaseY + wave.height);
          const stops = fillStops[i];
          for (let s = 0; s < stops.length; s++) {
            fillGradient.addColorStop(stops[s][0], stops[s][1]);
          }
          cachedGradients[i] = fillGradient;
          cachedBaseYs[i] = roundedBaseY;
        }

        ctx.fillStyle = fillGradient;
        ctx.fill();
      }

      // 2. Batch synaptic connection filaments into 3 quantized alpha buckets
      const maxDist = 105;
      const maxDistSq = maxDist * maxDist;
      filamentBuckets[0].length = 0;
      filamentBuckets[1].length = 0;
      filamentBuckets[2].length = 0;

      for (let i = 0; i < particles.length; i++) {
        const pi = particles[i];
        for (let j = i + 1; j < particles.length; j++) {
          const pj = particles[j];
          const dx = pi.x - pj.x;
          const dy = pi.y - pj.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < maxDistSq) {
            const ratio = distSq / maxDistSq;
            const bucketIdx = ratio < 0.25 ? 2 : ratio < 0.6 ? 1 : 0;
            const bucket = filamentBuckets[bucketIdx];
            bucket.push(pi.x, pi.y, pj.x, pj.y);
          }
        }
      }

      ctx.lineWidth = 0.8;
      ctx.strokeStyle = isDark ? "rgb(6, 182, 212)" : "rgb(14, 116, 144)";
      const baseFilamentAlpha = isDark ? 0.22 : 0.16;

      for (let b = 0; b < 3; b++) {
        const bucket = filamentBuckets[b];
        if (bucket.length === 0) continue;
        ctx.globalAlpha = FILAMENT_BUCKET_MULTS[b] * baseFilamentAlpha;
        ctx.beginPath();
        for (let k = 0; k < bucket.length; k += 4) {
          ctx.moveTo(bucket[k], bucket[k + 1]);
          ctx.lineTo(bucket[k + 2], bucket[k + 3]);
        }
        ctx.stroke();
      }

      // 3. Draw drifting synaptic stardust nodes using globalAlpha + constant fill strings
      const pColors = isDark ? DARK_PARTICLE_COLORS : LIGHT_PARTICLE_COLORS;
      const pMults = isDark ? DARK_PARTICLE_ALPHA_MULT : LIGHT_PARTICLE_ALPHA_MULT;
      const mouseDriftX = (mouse.x - 0.5) * 0.2;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!prefersReducedMotion) {
          p.y += p.vy;
          p.x += p.vx + mouseDriftX;

          if (p.y < -10) {
            p.y = height + 10;
            p.x = Math.random() * width;
          }
          if (p.x < -10) p.x = width + 10;
          if (p.x > width + 10) p.x = -10;

          p.alpha += (p.targetAlpha - p.alpha) * p.pulseSpeed;
          if (Math.abs(p.targetAlpha - p.alpha) < 0.02) {
            p.targetAlpha = 0.25 + Math.random() * 0.55;
          }
        }

        ctx.globalAlpha = p.alpha * pMults[p.colorType];
        ctx.fillStyle = pColors[p.colorType];
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
    };

    const render = (currentTime: number) => {
      if (!isVisible || prefersReducedMotion) {
        animationFrameId = 0;
        return;
      }

      const dt = Math.min(currentTime - lastTime, 64);
      lastTime = currentTime;
      drawFrame(dt);
      animationFrameId = requestAnimationFrame(render);
    };

    const startLoop = () => {
      if (prefersReducedMotion || !isVisible || animationFrameId !== 0) return;
      lastTime = performance.now();
      animationFrameId = requestAnimationFrame(render);
    };

    const stopLoop = () => {
      if (animationFrameId !== 0) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = 0;
      }
    };

    const handleVisibility = () => {
      isVisible = document.visibilityState === "visible";
      if (isVisible) {
        if (prefersReducedMotion) {
          drawFrame(0);
        } else {
          startLoop();
        }
      } else {
        stopLoop();
      }
    };

    const handleMotionChange = (e: MediaQueryListEvent) => {
      prefersReducedMotion = e.matches;
      if (prefersReducedMotion) {
        stopLoop();
        drawFrame(0);
      } else if (isVisible) {
        startLoop();
      }
    };

    const themeObserver = new MutationObserver(() => {
      const nextIsDark = document.documentElement.classList.contains("dark");
      if (nextIsDark !== isDark) {
        isDark = nextIsDark;
        if (prefersReducedMotion) {
          drawFrame(0);
        }
      }
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    document.addEventListener("visibilitychange", handleVisibility);
    motionQuery.addEventListener("change", handleMotionChange);

    // Draw initial static frame immediately; only animate when motion is allowed & tab is visible
    drawFrame(0);
    if (!prefersReducedMotion && isVisible) {
      startLoop();
    }

    return () => {
      stopLoop();
      themeObserver.disconnect();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", handleVisibility);
      motionQuery.removeEventListener("change", handleMotionChange);
    };
  }, [mounted]);

  if (!mounted) return null;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      suppressHydrationWarning
      className={`fade-group fixed inset-0 pointer-events-none select-none overflow-hidden z-0 transition-opacity duration-700 ${className}`}
    >
      {/* Lightweight Ambient Gradient Washes (no full-screen blur filters) */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_90%_65%_at_50%_-10%,rgba(14,116,144,0.10),rgba(79,70,229,0.04),transparent_72%)] dark:bg-[radial-gradient(ellipse_95%_75%_at_50%_-15%,rgba(6,182,212,0.22),rgba(99,102,241,0.10),transparent_75%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_85%_25%,rgba(2,132,199,0.06),transparent_65%)] dark:bg-[radial-gradient(ellipse_55%_45%_at_85%_25%,rgba(56,189,248,0.10),transparent_65%)]" />
      </div>

      {/* Neural Waves & Synaptic Constellation Canvas */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full block"
      />

      {/* Vignette & Micro Cyber-Grid Contrast Protection Mask */}
      <div className="absolute inset-0 subtle-grid opacity-45 dark:opacity-35 mask-[radial-gradient(ellipse_at_center,transparent_25%,black_90%)]" />

      {/* Central Reading Contrast Gradient (Keeps hero & text crisp) */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_30%,var(--bg)_95%)] opacity-45 dark:opacity-40" />
    </div>
  );
}
