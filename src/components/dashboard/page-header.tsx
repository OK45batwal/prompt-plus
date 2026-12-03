import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  eyebrow?: ReactNode;
  leading?: ReactNode;
  className?: string;
}

/**
 * Standardized dashboard page header with a single <h1>, consistent title
 * typography, optional description, and responsive actions slot.
 */
export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
  leading,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 min-w-0",
        className
      )}
    >
      <div className="min-w-0 flex-1">
        {eyebrow ? (
          <div className="mb-1.5 text-xs font-mono text-muted-foreground">
            {eyebrow}
          </div>
        ) : null}
        <div className="flex items-center gap-2 min-w-0">
          {leading}
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground break-words">
            {title}
          </h1>
        </div>
        {description ? (
          <p className="mt-1 text-xs sm:text-sm text-muted-foreground max-w-2xl leading-relaxed">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full">
          {actions}
        </div>
      ) : null}
    </header>
  );
}
