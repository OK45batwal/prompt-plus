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

export function LiveBackground({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const mouseRef = useRef({ x: 0.5, y: 0.5, targetX: 0.5, targetY: 0.5 });

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / (rect.width || 1)));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / (rect.height || 1)));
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

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let prefersReducedMotion = motionQuery.matches;

    const resize = () => {
      if (!canvas || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = rect.width || window.innerWidth || 1200;
      height = rect.height || window.innerHeight || 800;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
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

    let lastTime = performance.now();
    let isVisible = document.visibilityState === "visible";

    const drawFrame = (dt: number) => {
      if (!prefersReducedMotion) {
        mouseRef.current.x += (mouseRef.current.targetX - mouseRef.current.x) * 0.04;
        mouseRef.current.y += (mouseRef.current.targetY - mouseRef.current.y) * 0.04;
      }

      const isDark = document.documentElement.classList.contains("dark");
      ctx.clearRect(0, 0, width, height);

      // 1. Draw Neural Wave Ribbons (soft under-stroke instead of expensive shadowBlur)
      waves.forEach((wave, i) => {
        if (!prefersReducedMotion) {
          wave.phase += wave.speed * dt;
        }

        const baseY =
          height * wave.yOffset +
          (prefersReducedMotion ? 0 : (mouseRef.current.y - 0.5) * 36 * (i % 2 === 0 ? 1 : -1));
        const waveHeight = wave.height;

        ctx.beginPath();
        ctx.moveTo(0, baseY);

        const step = 24;
        for (let x = 0; x <= width + step; x += step) {
          const mouseInfluence = prefersReducedMotion
            ? 0
            : Math.sin((x / width) * Math.PI) * (mouseRef.current.x - 0.5) * 24;
          const y =
            baseY +
            Math.sin(x * wave.frequency + wave.phase) * wave.amplitude +
            Math.cos(x * wave.frequency * 0.55 + wave.phase * 0.75) * (wave.amplitude * 0.45) +
            mouseInfluence;
          ctx.lineTo(x, y);
        }

        // Soft ambient under-stroke (fast GPU path, avoids shadowBlur repaints)
        if (isDark) {
          const darkGlows = [
            "rgba(6, 182, 212, 0.14)",
            "rgba(99, 102, 241, 0.12)",
            "rgba(56, 189, 248, 0.11)",
            "rgba(168, 85, 247, 0.10)",
          ];
          const darkStrokes = [
            "rgba(6, 182, 212, 0.42)",
            "rgba(99, 102, 241, 0.38)",
            "rgba(56, 189, 248, 0.34)",
            "rgba(168, 85, 247, 0.32)",
          ];
          ctx.strokeStyle = darkGlows[i];
          ctx.lineWidth = wave.strokeWidth * 3.2;
          ctx.stroke();

          ctx.strokeStyle = darkStrokes[i];
          ctx.lineWidth = wave.strokeWidth;
          ctx.stroke();
        } else {
          const lightGlows = [
            "rgba(14, 116, 144, 0.08)",
            "rgba(79, 70, 229, 0.06)",
            "rgba(2, 132, 199, 0.07)",
            "rgba(14, 116, 144, 0.05)",
          ];
          const lightStrokes = [
            "rgba(14, 116, 144, 0.24)",
            "rgba(79, 70, 229, 0.18)",
            "rgba(2, 132, 199, 0.20)",
            "rgba(14, 116, 144, 0.16)",
          ];
          ctx.strokeStyle = lightGlows[i];
          ctx.lineWidth = wave.strokeWidth * 3;
          ctx.stroke();

          ctx.strokeStyle = lightStrokes[i];
          ctx.lineWidth = wave.strokeWidth;
          ctx.stroke();
        }

        // Fill translucent wave body below the wave line
        ctx.lineTo(width, height);
        ctx.lineTo(0, height);
        ctx.closePath();

        const fillGradient = ctx.createLinearGradient(0, baseY - wave.amplitude, 0, baseY + waveHeight);
        if (isDark) {
          if (i === 0) {
            fillGradient.addColorStop(0, "rgba(6, 182, 212, 0.14)");
            fillGradient.addColorStop(0.45, "rgba(20, 184, 166, 0.05)");
            fillGradient.addColorStop(1, "rgba(6, 182, 212, 0)");
          } else if (i === 1) {
            fillGradient.addColorStop(0, "rgba(99, 102, 241, 0.11)");
            fillGradient.addColorStop(0.5, "rgba(139, 92, 246, 0.04)");
            fillGradient.addColorStop(1, "rgba(99, 102, 241, 0)");
          } else if (i === 2) {
            fillGradient.addColorStop(0, "rgba(14, 165, 233, 0.10)");
            fillGradient.addColorStop(0.5, "rgba(6, 182, 212, 0.03)");
            fillGradient.addColorStop(1, "rgba(14, 165, 233, 0)");
          } else {
            fillGradient.addColorStop(0, "rgba(168, 85, 247, 0.09)");
            fillGradient.addColorStop(0.5, "rgba(99, 102, 241, 0.03)");
            fillGradient.addColorStop(1, "rgba(168, 85, 247, 0)");
          }
        } else {
          if (i === 0) {
            fillGradient.addColorStop(0, "rgba(14, 116, 144, 0.07)");
            fillGradient.addColorStop(0.4, "rgba(2, 132, 199, 0.025)");
            fillGradient.addColorStop(1, "rgba(14, 116, 144, 0)");
          } else if (i === 1) {
            fillGradient.addColorStop(0, "rgba(79, 70, 229, 0.05)");
            fillGradient.addColorStop(0.45, "rgba(99, 102, 241, 0.02)");
            fillGradient.addColorStop(1, "rgba(79, 70, 229, 0)");
          } else if (i === 2) {
            fillGradient.addColorStop(0, "rgba(2, 132, 199, 0.055)");
            fillGradient.addColorStop(0.45, "rgba(14, 116, 144, 0.02)");
            fillGradient.addColorStop(1, "rgba(2, 132, 199, 0)");
          } else {
            fillGradient.addColorStop(0, "rgba(14, 116, 144, 0.04)");
            fillGradient.addColorStop(1, "rgba(14, 116, 144, 0)");
          }
        }

        ctx.fillStyle = fillGradient;
        ctx.fill();
      });

      // 2. Draw synaptic connection filaments between near particles
      const maxDistSq = 105 * 105;
      ctx.lineWidth = 0.8;
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const distSq = dx * dx + dy * dy;
          if (distSq < maxDistSq) {
            const lineAlpha = (1 - Math.sqrt(distSq) / 105) * (isDark ? 0.22 : 0.16);
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.strokeStyle = isDark
              ? `rgba(6, 182, 212, ${lineAlpha})`
              : `rgba(14, 116, 144, ${lineAlpha})`;
            ctx.stroke();
          }
        }
      }

      // 3. Draw drifting synaptic stardust nodes
      particles.forEach((p) => {
        if (!prefersReducedMotion) {
          p.y += p.vy;
          p.x += p.vx + (mouseRef.current.x - 0.5) * 0.2;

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

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);

        if (isDark) {
          if (p.colorType === 0) {
            ctx.fillStyle = `rgba(6, 182, 212, ${p.alpha * 0.9})`;
          } else if (p.colorType === 1) {
            ctx.fillStyle = `rgba(165, 180, 252, ${p.alpha * 0.85})`;
          } else {
            ctx.fillStyle = `rgba(255, 255, 255, ${p.alpha * 0.75})`;
          }
        } else {
          if (p.colorType === 0) {
            ctx.fillStyle = `rgba(14, 116, 144, ${p.alpha * 0.65})`;
          } else if (p.colorType === 1) {
            ctx.fillStyle = `rgba(79, 70, 229, ${p.alpha * 0.55})`;
          } else {
            ctx.fillStyle = `rgba(217, 119, 6, ${p.alpha * 0.45})`;
          }
        }

        ctx.fill();
      });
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
      if (prefersReducedMotion) {
        drawFrame(0);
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
