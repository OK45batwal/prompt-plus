import React from "react";
import Image from "next/image";

interface LogoProps {
  className?: string;
  showText?: boolean;
  size?: number;
}

export function Logo({ className = "", showText = true, size = 26 }: LogoProps) {
  const iconSize = size + 6;

  return (
    <div className={`inline-flex items-center gap-2.5 select-none group ${className}`}>
      {/* Logo Icon with subtle hover scale & ring */}
      <span className="relative inline-flex shrink-0">
        <Image
          src="/prompt-plus-logo.png"
          alt="Prompt+ Logo"
          width={iconSize}
          height={iconSize}
          priority
          className="rounded-xl object-contain drop-shadow-xs transition-transform duration-300 group-hover:scale-105 shrink-0"
        />
        {/* Outer ring on hover */}
        <span
          className="absolute -inset-1 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity border border-primary/40 pointer-events-none"
        />
      </span>

      {showText && (
        <span className="font-extrabold tracking-tight text-foreground text-lg flex items-center">
          <span className="bg-linear-to-r from-cyan-700 via-cyan-600 to-cyan-700 dark:from-cyan-300 dark:via-cyan-400 dark:to-cyan-500 bg-clip-text text-transparent">P</span>
          <span>rompt</span>
          <span className="text-primary font-black text-xl ml-0.5 inline-block">+</span>
        </span>
      )}
    </div>
  );
}
