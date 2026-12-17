"use client";

import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Search,
  Menu,
  User,
  Settings,
  Key,
  LogOut,
  Home,
  Sparkles,
  BookOpen,
  Clock,
  Folder,
  GitCompare,
  BarChart3,
  FileText,
  Shield,
  Layers,
  FlaskConical,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { useSession, signOut } from "next-auth/react";
import { STORAGE_KEYS } from "@/lib/storage-keys";
import { NotificationBell } from "./notification-bell";
import { cn } from "@/lib/utils";

interface HeaderProps {
  onMenuClick?: () => void;
  isAdmin?: boolean;
}


interface NavItem {
  href: string;
  label: string;
  icon: typeof Home;
}

const navItems: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: Home },
  { href: "/dashboard/new", label: "New Prompt", icon: Sparkles },
  { href: "/dashboard/templates", label: "Templates", icon: FileText },
  { href: "/dashboard/library", label: "Library", icon: BookOpen },
  { href: "/dashboard/history", label: "History", icon: Clock },
  { href: "/dashboard/collections", label: "Collections", icon: Folder },
  { href: "/dashboard/batch", label: "Batch", icon: Layers },
  { href: "/dashboard/model-lab", label: "Model Lab", icon: FlaskConical },
  { href: "/dashboard/compare", label: "Compare", icon: GitCompare },
  { href: "/dashboard/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

export function Header({ onMenuClick, isAdmin = false }: HeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = useSession();
  const [userAvatar, setUserAvatar] = useState<string>("");

  const effectiveAvatar =
    userAvatar ||
    session?.user?.image ||
    (session?.user?.name
      ? `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(session.user.name)}&backgroundColor=06b6d4`
      : "https://api.dicebear.com/7.x/bottts/svg?seed=Architect&backgroundColor=06b6d4");

  useEffect(() => {
    const syncAvatar = () => {
      if (typeof window !== "undefined") {
        const saved = localStorage.getItem(STORAGE_KEYS.avatar);
        if (saved) setUserAvatar(saved);
      }
    };
    syncAvatar();
    window.addEventListener("promptplus:avatar_updated", syncAvatar);
    window.addEventListener("storage", syncAvatar);
    return () => {
      window.removeEventListener("promptplus:avatar_updated", syncAvatar);
      window.removeEventListener("storage", syncAvatar);
    };
  }, []);

  useEffect(() => {
    const userImg = session?.user?.image;
    if (userImg) {
      queueMicrotask(() => {
        if (!localStorage.getItem(STORAGE_KEYS.avatar)) {
          setUserAvatar(userImg);
        }
      });
    }
  }, [session]);

  const isActive = (href: string) => {
    if (href === "/dashboard") return pathname === "/dashboard";
    return pathname === href || pathname.startsWith(href + "/");
  };


  const triggerCommandPalette = () => {
    window.dispatchEvent(new CustomEvent("promptplus:open-command-palette"));
  };

  const navRef = useRef<HTMLElement | null>(null);
  const [navPill, setNavPill] = useState<{ left: number; width: number } | null>(null);

  const measureActiveTab = useCallback(() => {
    const navEl = navRef.current;
    if (!navEl) return;
    const activeEl = navEl.querySelector<HTMLElement>('[data-active="true"]');
    if (!activeEl) {
      setNavPill(null);
      return;
    }
    setNavPill({ left: activeEl.offsetLeft, width: activeEl.offsetWidth });
  }, []);

  useLayoutEffect(() => {
    measureActiveTab();
  }, [pathname, isAdmin, measureActiveTab]);

  useEffect(() => {
    const navEl = navRef.current;
    if (!navEl || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measureActiveTab());
    ro.observe(navEl);
    window.addEventListener("resize", measureActiveTab);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measureActiveTab);
    };
  }, [measureActiveTab]);

  return (
    <header className="sticky top-0 z-40 w-full bg-card/90 dark:bg-[#090d16]/90 backdrop-blur-xl border-b border-border/70 transition-colors">
      {/* Row 1: Top Utility Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
        {/* Left: Mobile Menu Trigger + Brand Logo */}
        <div className="flex items-center gap-3 shrink-0">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden h-8 w-8 text-muted-foreground hover:text-foreground"
            onClick={onMenuClick}
            aria-label="Open navigation menu"
          >
            <Menu className="h-4 w-4" />
          </Button>

          <Link
            href="/dashboard"
            className="flex items-center gap-2 hover:opacity-90 transition-opacity"
            aria-label="Prompt+ Dashboard"
          >
            <Logo size={22} />
          </Link>
        </div>

        {/* Center: Search Workspace ⌘K Input Pill */}
        <div className="flex-1 max-w-md mx-auto hidden md:flex items-center justify-center">
          <button
            type="button"
            onClick={triggerCommandPalette}
            className="group flex items-center justify-between gap-3 w-full max-w-md h-9.5 px-3.5 rounded-full border border-border/90 bg-background/90 dark:bg-card/85 hover:bg-card hover:border-primary/50 text-xs text-muted-foreground transition-[border-color,background-color,transform,box-shadow] active:scale-[0.99] cursor-pointer shadow-[0_1px_2px_rgba(15,23,42,0.05)] dark:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring whitespace-nowrap"
            aria-label="Search workspace"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Search className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary transition-colors shrink-0" aria-hidden="true" />
              <span className="truncate select-none font-normal text-foreground/75 group-hover:text-foreground">Search prompts, routes, tools…</span>
            </span>
            <span className="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
              <kbd className="inline-flex items-center rounded-md border border-border bg-muted/80 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground font-mono-zero">
                /
              </kbd>
              <kbd className="inline-flex items-center rounded-md border border-border bg-muted/80 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground font-mono-zero">
                ⌘K
              </kbd>
            </span>
          </button>
        </div>

        {/* Right: Actions (New Prompt CTA, Mobile Search, Theme Toggle, Notification Bell, Avatar) */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Mobile search button */}
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 md:hidden text-muted-foreground hover:text-foreground"
            onClick={triggerCommandPalette}
            aria-label="Open search command palette"
          >
            <Search className="h-4 w-4" />
          </Button>

          {/* Quick New Prompt CTA Button */}
          <Link
            href="/dashboard/new"
            className="inline-flex items-center gap-1.5 h-8.5 px-3.5 sm:px-4 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs shadow-xs hover:shadow-cyan-500/20 active:scale-95 transition-all shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5 text-slate-950 stroke-[2.2]" />
            <span className="font-semibold">New Prompt</span>
          </Link>

          {/* Theme Toggle */}
          <ThemeToggle />

          {/* Notification Center */}
          <NotificationBell />

          {/* User Profile Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger
              className="relative h-8 w-8 rounded-full ring-2 ring-cyan-500/80 ring-offset-2 ring-offset-background hover:ring-cyan-400 transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer flex items-center justify-center shrink-0 ml-0.5"
              aria-label="User menu"
            >
              <Avatar className="h-7 w-7 rounded-full overflow-hidden">
                <AvatarImage src={effectiveAvatar} alt="User Avatar" className="object-cover w-full h-full" />
                <AvatarFallback className="text-[10px] bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 font-bold">
                  {session?.user?.name ? session.user.name.slice(0, 2).toUpperCase() : "AI"}
                </AvatarFallback>
              </Avatar>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 p-1.5 rounded-2xl border border-border/80 bg-card/95 backdrop-blur-xl shadow-xl">
              <div className="px-2 py-1.5 mb-1 border-b border-border/50">
                <p className="text-xs font-semibold text-foreground truncate">
                  {session?.user?.name || "Prompt Architect"}
                </p>
                <p className="text-[11px] text-muted-foreground truncate font-mono">
                  {session?.user?.email || "architect@promptplus.ai"}
                </p>
              </div>
              <DropdownMenuItem
                onClick={() => router.push("/dashboard/settings")}
                className="cursor-pointer gap-2 rounded-lg text-xs"
              >
                <User className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Profile &amp; Settings</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => router.push("/dashboard/settings")}
                className="cursor-pointer gap-2 rounded-lg text-xs"
              >
                <Key className="h-3.5 w-3.5 text-muted-foreground" />
                <span>API Keys Vault</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator className="my-1" />
              <DropdownMenuItem
                onClick={() => router.push("/dashboard/settings")}
                className="cursor-pointer gap-2 rounded-lg text-xs"
              >
                <Settings className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Engine Preferences</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator className="my-1" />
              <DropdownMenuItem
                onClick={async () => {
                  if (typeof window !== "undefined") {
                    try {
                      localStorage.removeItem(STORAGE_KEYS.legacyApiKeys);
                    } catch {
                      // ignore
                    }
                  }
                  await signOut({ callbackUrl: "/" });
                }}
                className="cursor-pointer gap-2 rounded-lg text-xs text-destructive focus:text-destructive"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Log out</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Row 2: Horizontal Navigation Tabs Bar */}
      <div className="border-t border-border/50 bg-background/50 dark:bg-[#070a10]/50 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav
            ref={navRef}
            aria-label="Dashboard Horizontal Navigation"
            className="relative flex items-center gap-1 overflow-x-auto py-2 scrollbar-none"
          >
            {navPill && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-2 bottom-2 left-0 rounded-full border border-cyan-600/35 bg-cyan-500/10 dark:bg-cyan-950/45 dark:border-cyan-500/50 shadow-2xs tap-pill-glide"
                style={{
                  width: `${navPill.width}px`,
                  transform: `translateX(${navPill.left}px)`,
                }}
              />
            )}
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  data-active={active ? "true" : undefined}
                  className={cn(
                    "group relative z-10 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs whitespace-nowrap transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "text-cyan-700 font-medium dark:text-cyan-400"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/40 font-normal"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-3.5 w-3.5 shrink-0 transition-colors",
                      active ? "text-cyan-700 dark:text-cyan-400" : "text-muted-foreground group-hover:text-foreground"
                    )}
                  />
                  <span>{item.label}</span>
                  {active && (
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-cyan-600 dark:bg-cyan-400 shrink-0 ml-1"
                      aria-hidden="true"
                    />
                  )}
                </Link>
              );
            })}

            {isAdmin && (
              <Link
                href="/dashboard/admin"
                data-active={isActive("/dashboard/admin") ? "true" : undefined}
                className={cn(
                  "group relative z-10 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs whitespace-nowrap transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isActive("/dashboard/admin")
                    ? "text-cyan-700 font-medium dark:text-cyan-400"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/40 font-normal"
                )}
              >
                <Shield
                  className={cn(
                    "h-3.5 w-3.5 shrink-0 transition-colors",
                    isActive("/dashboard/admin")
                      ? "text-cyan-700 dark:text-cyan-400"
                      : "text-muted-foreground group-hover:text-foreground"
                  )}
                />
                <span>Admin</span>
                {isActive("/dashboard/admin") && (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-cyan-600 dark:bg-cyan-400 shrink-0 ml-1"
                    aria-hidden="true"
                  />
                )}
              </Link>
            )}
          </nav>
        </div>
      </div>
    </header>
  );
}
