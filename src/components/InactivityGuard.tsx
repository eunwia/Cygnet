"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { clearAllDrafts, flushPendingSaves } from "@/lib/drafts";

const INACTIVITY_LIMIT_MS = 30 * 60 * 1000; // 30 minutes
const CHECK_INTERVAL_MS = 15 * 1000; // check every 15s
const STORAGE_KEY = "cygnet-last-activity";

export function InactivityGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const loggingOutRef = useRef(false);

  useEffect(() => {
    const updateActivity = () => {
      try {
        localStorage.setItem(STORAGE_KEY, String(Date.now()));
      } catch {
        // Ignore storage errors
      }
    };

    // Initialize timestamp on mount
    updateActivity();

    const events: (keyof WindowEventMap)[] = [
      "mousemove",
      "keydown",
      "pointerdown",
      "scroll",
      "touchstart",
    ];

    events.forEach((event) =>
      window.addEventListener(event, updateActivity, { passive: true })
    );

    const checkTimeout = async () => {
      if (loggingOutRef.current) return;
      let lastActivity = Date.now();
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed = Number(stored);
          if (!Number.isNaN(parsed)) lastActivity = parsed;
        }
      } catch {
        // Ignore
      }

      if (Date.now() - lastActivity >= INACTIVITY_LIMIT_MS) {
        loggingOutRef.current = true;
        await flushPendingSaves().catch(() => false);
        clearAllDrafts();
        await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
        router.replace("/login?reason=timeout");
        router.refresh();
      }
    };

    const interval = window.setInterval(checkTimeout, CHECK_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void checkTimeout();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      events.forEach((event) =>
        window.removeEventListener(event, updateActivity)
      );
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [router]);

  return <>{children}</>;
}
