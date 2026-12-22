"use client";

import { useEffect, useRef } from "react";
import { SessionProvider as NextAuthSessionProvider, useSession } from "next-auth/react";
import type { Session } from "next-auth";

function SessionSyncWatcher() {
  const { status } = useSession();
  const prevStatusRef = useRef<string | null>(null);

  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = status;

    if (status === "authenticated" && prev !== "authenticated") {
      window.dispatchEvent(new CustomEvent("promptplus:request_sync"));
    } else if (prev === "authenticated" && status === "unauthenticated") {
      window.dispatchEvent(new CustomEvent("promptplus:request_sync"));
    }
  }, [status]);

  return null;
}

export function SessionProvider({
  children,
  session,
}: {
  children: React.ReactNode;
  session?: Session | null;
}) {
  return (
    <NextAuthSessionProvider session={session}>
      <SessionSyncWatcher />
      {children}
    </NextAuthSessionProvider>
  );
}
