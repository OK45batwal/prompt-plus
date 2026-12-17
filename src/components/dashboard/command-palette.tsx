"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Search, Sparkles, Folder, Settings, Puzzle, Plus, BookOpen, Layers, X, Command } from "lucide-react";
import { curatedPrompts } from "@/lib/curated-prompts";

const NAV_ITEMS = [
  { label: "New Prompt Studio", href: "/dashboard/new", icon: Plus, category: "Navigation" },
  { label: "Saved Prompt Library", href: "/dashboard/library", icon: BookOpen, category: "Navigation" },
  { label: "Side-by-Side Model Lab", href: "/dashboard/model-lab", icon: Sparkles, category: "Navigation" },
  { label: "Prompt Collections", href: "/dashboard/collections", icon: Folder, category: "Navigation" },
  { label: "Prompt Templates", href: "/dashboard/templates", icon: Layers, category: "Navigation" },
  { label: "Settings & API Vault", href: "/dashboard/settings", icon: Settings, category: "Navigation" },
  { label: "Chrome Extension Guide", href: "/extension", icon: Puzzle, category: "Navigation" },
];

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<"all" | "routes" | "curated">("all");
  const [activeIndex, setActiveIndex] = useState(0);
  const router = useRouter();

  const filteredNav = useMemo(
    () =>
      scope === "curated"
        ? []
        : NAV_ITEMS.filter((item) =>
            item.label.toLowerCase().includes(query.toLowerCase())
          ),
    [query, scope]
  );

  const filteredCurated = useMemo(
    () =>
      scope === "routes"
        ? []
        : curatedPrompts
            .filter(
              (item) =>
                item.title.toLowerCase().includes(query.toLowerCase()) ||
                item.category.toLowerCase().includes(query.toLowerCase()) ||
                item.description.toLowerCase().includes(query.toLowerCase())
            )
            .slice(0, scope === "curated" ? 10 : 5),
    [query, scope]
  );

  const allResults = useMemo(
    () => [
      ...filteredNav.map((item) => item.href),
      ...filteredCurated.map((item) => `/dashboard/library?search=${encodeURIComponent(item.title)}`),
    ],
    [filteredNav, filteredCurated]
  );

  const handleSelect = useCallback(
    (href: string) => {
      setOpen(false);
      setQuery("");
      setActiveIndex(0);
      router.push(href);
    },
    [router]
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen((prev) => {
          const next = !prev;
          if (!next) {
            setQuery("");
            setActiveIndex(0);
          }
          return next;
        });
      } else if (
        e.key === "/" &&
        !open &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !(e.target instanceof HTMLElement && (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName) || e.target.isContentEditable))
      ) {
        e.preventDefault();
        setOpen(true);
        setActiveIndex(0);
      } else if (e.key === "Escape" && open) {
        setOpen(false);
        setQuery("");
        setActiveIndex(0);
      } else if (open && e.key === "ArrowDown") {
        e.preventDefault();
        if (allResults.length > 0) {
          setActiveIndex((prev) => (prev + 1) % allResults.length);
        }
      } else if (open && e.key === "ArrowUp") {
        e.preventDefault();
        if (allResults.length > 0) {
          setActiveIndex((prev) => (prev - 1 + allResults.length) % allResults.length);
        }
      } else if (open && e.key === "Enter" && allResults.length > 0) {
        e.preventDefault();
        const target = allResults[activeIndex] ?? allResults[0];
        if (target) handleSelect(target);
      }
    },
    [open, allResults, activeIndex, handleSelect]
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    const handleOpen = () => {
      setOpen(true);
      setActiveIndex(0);
    };
    window.addEventListener("promptplus:open-command-palette", handleOpen);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("promptplus:open-command-palette", handleOpen);
    };
  }, [handleKeyDown]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setOpen(false);
          setQuery("");
        }
      }}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-start justify-center pt-16 sm:pt-24 p-4"
    >
      <div className="bg-card border rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[80vh] animate-in fade-in zoom-in-95 duration-150">
        {/* Search Input Header */}
        <div className="p-3 sm:p-4 border-b space-y-2.5">
          <div className="flex items-center gap-3">
            <Search className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              placeholder="Type a command, search prompts, or jump to route…"
              className="w-full bg-transparent text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md placeholder:text-muted-foreground"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery("");
                  setActiveIndex(0);
                }}
                className="text-muted-foreground hover:text-foreground rounded-md p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            <kbd className="hidden sm:inline-flex items-center gap-0.5 px-2 py-0.5 rounded border bg-muted text-[11px] text-muted-foreground font-mono-zero shrink-0">
              Esc
            </kbd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div role="tablist" aria-label="Filter search results" className="relative inline-grid grid-cols-3 rounded-lg bg-muted/70 p-0.5 border border-border/70">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc((100%-0.25rem)/3)] rounded-md bg-card shadow-2xs tap-pill-glide"
                style={{
                  transform: `translateX(${(scope === "all" ? 0 : scope === "routes" ? 1 : 2) * 100}%)`,
                }}
              />
              {(
                [
                  { id: "all", label: "All" },
                  { id: "routes", label: "Routes" },
                  { id: "curated", label: "Curated" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={scope === tab.id}
                  onClick={() => {
                    setScope(tab.id);
                    setActiveIndex(0);
                  }}
                  className={`relative z-10 px-2.5 py-1 text-xs font-medium whitespace-nowrap rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    scope === tab.id ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {allResults.length} {allResults.length === 1 ? "result" : "results"}
            </span>
          </div>
        </div>

        {/* Results List */}
        <div className="overflow-y-auto p-2 space-y-4">
          {/* Navigation Section */}
          {filteredNav.length > 0 && (
            <div>
              <div className="px-3 py-1.5 text-[11px] font-semibold text-muted-foreground tracking-wide">
                Pages &amp; Navigation
              </div>
              <div className="space-y-0.5">
                {filteredNav.map((item, idx) => {
                  const isSelected = activeIndex === idx;
                  return (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => handleSelect(item.href)}
                      onMouseEnter={() => setActiveIndex(idx)}
                      className={`w-full text-left px-3 py-2 rounded-xl flex items-center justify-between transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        isSelected
                          ? "bg-primary/10 text-primary"
                          : "hover:bg-primary/10 hover:text-primary"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <item.icon className={`h-4 w-4 shrink-0 ${isSelected ? "text-primary" : "text-muted-foreground group-hover:text-primary"}`} />
                        <span className="text-xs font-medium truncate">{item.label}</span>
                      </div>
                      <span className="text-[11px] text-muted-foreground font-mono-zero whitespace-nowrap shrink-0">Go to →</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Curated Prompt Blueprints Section */}
          {filteredCurated.length > 0 && (
            <div>
              <div className="px-3 py-1.5 text-[11px] font-semibold text-muted-foreground tracking-wide">
                Curated Prompt Blueprints
              </div>
              <div className="space-y-1">
                {filteredCurated.map((item, idx) => {
                  const globalIdx = filteredNav.length + idx;
                  const isSelected = activeIndex === globalIdx;
                  return (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => handleSelect(`/dashboard/library?search=${encodeURIComponent(item.title)}`)}
                      onMouseEnter={() => setActiveIndex(globalIdx)}
                      className={`w-full text-left p-2.5 rounded-xl border transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        isSelected
                          ? "bg-primary/10 border-primary/40"
                          : "bg-muted/30 hover:bg-primary/10 hover:border-primary/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className={`text-xs font-bold truncate ${isSelected ? "text-primary" : "group-hover:text-primary"}`}>{item.title}</span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full border bg-background font-medium text-muted-foreground whitespace-nowrap shrink-0">
                          {item.category}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground line-clamp-1">{item.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {filteredNav.length === 0 && filteredCurated.length === 0 && (
            <div className="p-8 text-center space-y-3">
              <p className="text-xs text-muted-foreground">
                No matching pages or prompt blueprints found for &quot;{query}&quot;.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setScope("all");
                  setActiveIndex(0);
                }}
                className="inline-flex items-center justify-center rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Reset search
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t bg-muted/20 text-[11px] text-muted-foreground flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Command className="h-3.5 w-3.5 shrink-0" />
            <span>Prompt+ Global Command Palette</span>
          </div>
          <span className="whitespace-nowrap">
            Use <kbd className="px-1.5 py-0.5 rounded border bg-background text-[11px] font-mono-zero">↑</kbd>{" "}
            <kbd className="px-1.5 py-0.5 rounded border bg-background text-[11px] font-mono-zero">↓</kbd> to navigate
          </span>
        </div>
      </div>
    </div>
  );
}
