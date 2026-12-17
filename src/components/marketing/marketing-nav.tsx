"use client";

import { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { Menu, X, ArrowRight, Sparkles } from "lucide-react";

function GithubIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"/>
    </svg>
  );
}

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export function MarketingNav() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const desktopNavRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);
  const pathname = usePathname();
  const [navPill, setNavPill] = useState<{ left: number; width: number } | null>(null);

  const measureNavPill = useCallback(() => {
    const container = desktopNavRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>('[data-active="true"]');
    if (!activeEl) {
      setNavPill(null);
      return;
    }
    setNavPill({ left: activeEl.offsetLeft, width: activeEl.offsetWidth });
  }, []);

  useLayoutEffect(() => {
    measureNavPill();
  }, [pathname, measureNavPill]);

  useEffect(() => {
    window.addEventListener("resize", measureNavPill);
    return () => window.removeEventListener("resize", measureNavPill);
  }, [measureNavPill]);

  useEffect(() => {
    if (mobileOpen) {
      wasOpenRef.current = true;
      const drawer = drawerRef.current;
      if (!drawer) return;

      const focusableSelector =
        'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';
      const focusables = Array.from(drawer.querySelectorAll<HTMLElement>(focusableSelector));
      if (focusables.length > 0) {
        focusables[0].focus();
      }

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          e.preventDefault();
          setMobileOpen(false);
          return;
        }
        if (e.key === "Tab" && focusables.length > 0) {
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey) {
            if (document.activeElement === first || !drawer.contains(document.activeElement)) {
              e.preventDefault();
              last.focus();
            }
          } else if (document.activeElement === last || !drawer.contains(document.activeElement)) {
            e.preventDefault();
            first.focus();
          }
        }
      };

      document.addEventListener("keydown", handleKeyDown);
      return () => document.removeEventListener("keydown", handleKeyDown);
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus();
    }
  }, [mobileOpen]);

  return (
    <header className="fixed top-0 left-0 right-0 z-50 px-4 pt-3 sm:pt-4 flex justify-center pointer-events-none">
      <nav
        aria-label="Main Navigation"
        className="pointer-events-auto flex items-center justify-between gap-2 sm:gap-6 rounded-full border border-border dark:border-white/10 bg-card/92 dark:bg-card/88 backdrop-blur-md px-3.5 sm:px-5 h-13 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] dark:shadow-sm w-full max-w-5xl transition-all duration-300"
      >
        <Link href="/" className={`flex items-center gap-2 shrink-0 whitespace-nowrap hover:opacity-90 transition-opacity rounded-lg ${focusRing}`}>
          <Logo size={22} />
        </Link>

        {/* Desktop Navigation Links */}
        <div ref={desktopNavRef} className="relative hidden sm:flex items-center gap-0.5 md:gap-1">
          {navPill && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 bottom-0 left-0 rounded-full bg-accent/80 border border-border/70 tap-pill-glide"
              style={{
                width: `${navPill.width}px`,
                transform: `translateX(${navPill.left}px)`,
              }}
            />
          )}
          <Link
            href="/#pipeline"
            className={`relative z-10 whitespace-nowrap text-xs md:text-sm font-medium text-muted-foreground hover:text-foreground transition-colors px-2.5 py-1.5 rounded-full hover:bg-accent/60 ${focusRing}`}
          >
            Pipeline
          </Link>
          <Link
            href="/#compare"
            className={`relative z-10 whitespace-nowrap text-xs md:text-sm font-medium text-muted-foreground hover:text-foreground transition-colors px-2.5 py-1.5 rounded-full hover:bg-accent/60 ${focusRing}`}
          >
            Compare
          </Link>
          <Link
            href="/extension"
            data-active={pathname === "/extension" ? "true" : undefined}
            className={`relative z-10 whitespace-nowrap text-xs md:text-sm font-medium transition-colors px-2.5 py-1.5 rounded-full ${pathname === "/extension" ? "text-foreground" : "text-muted-foreground hover:text-foreground hover:bg-accent/60"} ${focusRing}`}
          >
            Extension
          </Link>
          <Link
            href="/prompt-engineering-guide"
            data-active={pathname === "/prompt-engineering-guide" ? "true" : undefined}
            className={`relative z-10 whitespace-nowrap text-xs md:text-sm font-medium transition-colors px-2.5 py-1.5 rounded-full hidden lg:inline ${pathname === "/prompt-engineering-guide" ? "text-foreground" : "text-muted-foreground hover:text-foreground hover:bg-accent/60"} ${focusRing}`}
          >
            Guide
          </Link>
          <Link
            href="/dashboard/new"
            className={`whitespace-nowrap text-xs md:text-sm font-semibold text-primary hover:text-primary transition-colors px-2.5 py-1.5 rounded-full hover:bg-primary/10 flex items-center gap-1 ${focusRing}`}
          >
            <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
            Studio
          </Link>
          <a
            href="https://github.com/OK45batwal/prompt-plus"
            target="_blank"
            rel="noopener noreferrer"
            className={`whitespace-nowrap text-xs md:text-sm font-medium text-muted-foreground hover:text-foreground transition-colors px-2.5 py-1.5 rounded-full hover:bg-accent/60 inline-flex items-center gap-1.5 ${focusRing}`}
            aria-label="GitHub Repository"
          >
            <GithubIcon className="h-3.5 w-3.5 shrink-0" />
          </a>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:flex items-center gap-2">
            <ThemeToggle />
            <Link
              href="/login"
              className={`whitespace-nowrap text-xs sm:text-sm font-medium text-muted-foreground hover:text-foreground transition-colors px-3 py-1.5 rounded-full hover:bg-accent/60 ${focusRing}`}
            >
              Log in
            </Link>
          </div>
          <Link
            href="/dashboard/new"
            className={`whitespace-nowrap group h-8.5 inline-flex items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground pl-3.5 pr-1.5 text-xs sm:text-sm font-semibold hover:bg-primary/90 transition-all duration-200 active:scale-[0.98] shadow-brand ${focusRing}`}
          >
            <span>Try Free</span>
            <span className="pointer-events-none flex h-6 w-6 items-center justify-center rounded-full bg-primary-foreground/20 text-primary-foreground transition-transform group-hover:translate-x-0.5 shrink-0">
              <ArrowRight className="h-3 w-3" />
            </span>
          </Link>

          {/* Mobile menu trigger */}
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            className={`sm:hidden flex h-8.5 w-8.5 shrink-0 items-center justify-center whitespace-nowrap rounded-full border border-border/80 text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors ${focusRing}`}
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </nav>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          ref={drawerRef}
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation Drawer"
          className="pointer-events-auto fixed inset-x-4 top-20 z-50 rounded-2xl border border-border dark:border-white/10 bg-card/95 dark:bg-card/95 backdrop-blur-md p-5 shadow-[0_16px_40px_-8px_rgba(15,23,42,0.12)] dark:shadow-xl sm:hidden animate-scale-in"
        >
          <div className="flex flex-col gap-3">
            <Link
              href="/#pipeline"
              onClick={() => setMobileOpen(false)}
              className={`px-3 py-2 text-sm font-medium rounded-lg hover:bg-accent/70 transition-colors flex items-center justify-between ${focusRing}`}
            >
              <span>Architecture Pipeline</span>
              <span className="text-xs text-muted-foreground">4 Stages</span>
            </Link>
            <Link
              href="/#compare"
              onClick={() => setMobileOpen(false)}
              className={`px-3 py-2 text-sm font-medium rounded-lg hover:bg-accent/70 transition-colors flex items-center justify-between ${focusRing}`}
            >
              <span>Side-by-Side Compare</span>
              <span className="text-xs text-muted-foreground">Diff Plan</span>
            </Link>
            <Link
              href="/dashboard/new"
              onClick={() => setMobileOpen(false)}
              className={`px-3 py-2 text-sm font-medium rounded-lg hover:bg-accent/70 transition-colors flex items-center justify-between text-primary ${focusRing}`}
            >
              <span className="flex items-center gap-2">
                <Sparkles className="h-4 w-4" />
                Prompt Studio
              </span>
              <span className="text-xs text-primary">Interactive</span>
            </Link>
            <Link
              href="/extension"
              onClick={() => setMobileOpen(false)}
              className={`px-3 py-2 text-sm font-medium rounded-lg hover:bg-accent/70 transition-colors flex items-center justify-between ${focusRing}`}
            >
              <span>Chrome Extension</span>
              <span className="text-xs text-muted-foreground">In-chat dock</span>
            </Link>
            <Link
              href="/prompt-engineering-guide"
              onClick={() => setMobileOpen(false)}
              className={`px-3 py-2 text-sm font-medium rounded-lg hover:bg-accent/70 transition-colors flex items-center justify-between ${focusRing}`}
            >
              <span>Prompt Guide</span>
              <span className="text-xs text-muted-foreground">Frameworks</span>
            </Link>
            <Link
              href="/prompt-templates"
              onClick={() => setMobileOpen(false)}
              className={`px-3 py-2 text-sm font-medium rounded-lg hover:bg-accent/70 transition-colors flex items-center justify-between ${focusRing}`}
            >
              <span>Templates</span>
              <span className="text-xs text-muted-foreground">Pre-built</span>
            </Link>
            <a
              href="https://github.com/OK45batwal/prompt-plus"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileOpen(false)}
              className={`px-3 py-2 text-sm font-medium rounded-lg hover:bg-accent/70 transition-colors flex items-center justify-between ${focusRing}`}
            >
              <span className="flex items-center gap-2">
                <GithubIcon className="h-4 w-4" />
                GitHub
              </span>
              <span className="text-xs text-muted-foreground">GitHub Repo</span>
            </a>

            <div className="pt-3 mt-1 border-t border-border/80 flex items-center justify-between gap-2">
              <ThemeToggle />
              <div className="flex items-center gap-2 flex-1">
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className={`flex-1 whitespace-nowrap text-center py-2 text-xs font-semibold rounded-lg border border-border hover:bg-accent/70 transition-colors ${focusRing}`}
                >
                  Log in
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setMobileOpen(false)}
                  className={`flex-1 whitespace-nowrap text-center py-2 text-xs font-semibold rounded-lg bg-primary text-primary-foreground shadow-brand hover:bg-primary/90 transition-colors ${focusRing}`}
                >
                  Get Started
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
