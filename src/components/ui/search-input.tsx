"use client";

import * as React from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SearchInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange"> {
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
  containerClassName?: string;
  shortcutHint?: string;
}

export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  (
    {
      value,
      onChange,
      onClear,
      containerClassName,
      className,
      shortcutHint,
      placeholder = "Search…",
      ...props
    },
    ref
  ) => {
    const inputRef = React.useRef<HTMLInputElement | null>(null);

    React.useImperativeHandle(ref, () => inputRef.current as HTMLInputElement);

    const handleClear = () => {
      onChange("");
      onClear?.();
      inputRef.current?.focus();
    };

    return (
      <div
        className={cn(
          "group relative flex items-center w-full min-w-0 rounded-xl border border-border/90 bg-card shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:bg-card/80 dark:shadow-none transition-[border-color,box-shadow,background-color] focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20",
          containerClassName
        )}
      >
        <Search
          className="pointer-events-none absolute left-3.5 h-4 w-4 text-muted-foreground transition-colors group-focus-within:text-primary shrink-0"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={cn(
            "h-10 w-full min-w-0 bg-transparent pl-10 text-sm text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-0",
            value ? "pr-9" : shortcutHint ? "pr-14" : "pr-3.5",
            className
          )}
          {...props}
        />
        {value ? (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear search"
            className="absolute right-2.5 inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : shortcutHint ? (
          <kbd className="pointer-events-none absolute right-2.5 hidden sm:inline-flex items-center rounded border border-border bg-muted/70 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground font-mono-zero">
            {shortcutHint}
          </kbd>
        ) : null}
      </div>
    );
  }
);
SearchInput.displayName = "SearchInput";
