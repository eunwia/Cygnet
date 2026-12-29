"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, LogOut } from "lucide-react";
import { clearAllDrafts, flushPendingSaves } from "@/lib/drafts";

interface LogoutButtonProps {
  className?: string;
}

export function LogoutButton({ className = "" }: LogoutButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [showSaveWarning, setShowSaveWarning] = useState(false);

  async function completeLogout() {
    setLoading(true);
    clearAllDrafts();
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/login?reason=signed_out");
      router.refresh();
    }
  }

  async function handleLogout() {
    if (loading) return;
    setLoading(true);

    const saved = await flushPendingSaves();
    if (!saved) {
      setLoading(false);
      setShowSaveWarning(true);
      return;
    }

    await completeLogout();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handleLogout()}
        disabled={loading}
        className={`inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm text-[var(--text)] hover:bg-[var(--card-muted)] disabled:opacity-60 transition-colors cursor-pointer ${className}`}
      >
        <LogOut className="h-4 w-4" strokeWidth={1.6} />
        <span>{loading ? "Signing out..." : "Log out"}</span>
      </button>

      {showSaveWarning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/35 backdrop-blur-[1px]"
            onClick={() => setShowSaveWarning(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-10 w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--danger)]/15 text-[var(--danger)]">
                <AlertTriangle className="h-4 w-4" strokeWidth={1.8} />
              </div>
              <div>
                <h3 className="text-base font-semibold tracking-tight">
                  Unsaved changes could not be saved
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  Saving your latest page edits failed. Logging out now will
                  clear your local drafts and discard those unsaved changes.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSaveWarning(false)}
                className="rounded-xl border border-[var(--border)] px-4 py-2 text-xs hover:bg-[var(--card-muted)] cursor-pointer"
              >
                Stay &amp; retry
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void completeLogout()}
                className="rounded-xl bg-[var(--danger)] text-white px-4 py-2 text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                Discard &amp; log out
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
