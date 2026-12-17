"use client";

import { useTheme } from "next-themes";
import { useSyncExternalStore, useCallback, useRef, useEffect, MouseEvent } from "react";
import { Sun, Moon } from "lucide-react";

const emptySubscribe = () => () => {};

interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className = "" }: ThemeToggleProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const transitionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (transitionTimeoutRef.current) {
        clearTimeout(transitionTimeoutRef.current);
      }
    };
  }, []);

  const toggleTheme = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      const nextTheme = resolvedTheme === "dark" ? "light" : "dark";

      // If browser supports View Transitions API and reduced motion is false
      if (
        typeof document !== "undefined" &&
        "startViewTransition" in document &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        const endRadius = Math.hypot(
          Math.max(x, window.innerWidth - x),
          Math.max(y, window.innerHeight - y)
        );

        const transition = (document as Document & {
          startViewTransition: (callback: () => void) => {
            ready: Promise<void>;
          };
        }).startViewTransition(() => {
          setTheme(nextTheme);
        });

        transition.ready
          .then(() => {
            const clipPath = [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ];

            document.documentElement.animate(
              {
                clipPath,
              },
              {
                duration: 420,
                easing: "cubic-bezier(0.16, 1, 0.3, 1)",
                pseudoElement: "::view-transition-new(root)",
              }
            );
          })
          .catch(() => {
            // Ignore aborted view transitions (e.g., rapid clicks or tab switch)
          });
      } else {
        // Fallback smooth transition
        if (typeof document !== "undefined") {
          if (transitionTimeoutRef.current) {
            clearTimeout(transitionTimeoutRef.current);
          }
          document.documentElement.classList.add("theme-transition");
          transitionTimeoutRef.current = setTimeout(() => {
            document.documentElement.classList.remove("theme-transition");
            transitionTimeoutRef.current = null;
          }, 350);
        }
        setTheme(nextTheme);
      }
    },
    [resolvedTheme, setTheme]
  );

  const isDark = mounted ? resolvedTheme === "dark" : false;

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={`group relative flex h-8.5 w-8.5 items-center justify-center whitespace-nowrap rounded-full border border-border bg-card/90 hover:bg-accent hover:border-primary/40 text-foreground transition-all duration-300 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${className}`}
    >
      <div className="relative h-4 w-4 overflow-hidden flex items-center justify-center">
        {/* Sun Icon (light mode) */}
        <Sun
          className={`absolute h-4 w-4 text-amber-600 dark:text-amber-400 transition-all duration-500 transform ${
            isDark ? "-rotate-90 scale-0 opacity-0" : "rotate-0 scale-100 opacity-100"
          }`}
        />
        {/* Moon Icon (dark mode) */}
        <Moon
          className={`absolute h-4 w-4 text-cyan-700 dark:text-cyan-400 transition-all duration-500 transform ${
            isDark ? "rotate-0 scale-100 opacity-100" : "rotate-90 scale-0 opacity-0"
          }`}
        />
      </div>
      <span className="sr-only">Toggle theme</span>
    </button>
  );
}
