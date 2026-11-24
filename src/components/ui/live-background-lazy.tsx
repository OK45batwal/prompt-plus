"use client";

import dynamic from "next/dynamic";

const LiveBackground = dynamic(
  () => import("./live-background").then((mod) => mod.LiveBackground),
  { ssr: false }
);

export function LiveBackgroundLazy({ className = "" }: { className?: string }) {
  return <LiveBackground className={className} />;
}
