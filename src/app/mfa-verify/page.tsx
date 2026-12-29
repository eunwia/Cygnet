"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { SwanLogo } from "@/components/SwanLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LogoutButton } from "@/components/LogoutButton";

export default function MfaVerifyPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/mfa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        next?: string;
        error?: string;
      };

      if (!res.ok) {
        setError(data.error || "Invalid code. Please try again.");
        setLoading(false);
        return;
      }

      router.replace(data.next || "/");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <header className="w-full bg-[var(--header)] border-b border-[var(--border)] px-5 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <SwanLogo size={24} />
          <span className="font-medium tracking-tight text-base">Cygnet</span>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <LogoutButton />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-5">
        <div className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--card)] p-7 shadow-sm">
          <div className="flex flex-col items-center text-center mb-6">
            <div className="h-11 w-11 rounded-2xl bg-[var(--header)] border border-[var(--border)] flex items-center justify-center mb-3">
              <ShieldCheck className="h-5 w-5" strokeWidth={1.6} />
            </div>
            <h1 className="text-xl font-semibold tracking-tight">
              Two-factor check
            </h1>
            <p className="text-sm text-[var(--text-muted)] mt-1">
              Enter the 6-digit code from your authenticator app.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger)]/10 px-3.5 py-2.5 text-xs text-[var(--danger)]"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="mfa-code"
                className="block text-xs font-medium text-[var(--text-muted)] mb-1.5"
              >
                Authenticator code
              </label>
              <input
                id="mfa-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                maxLength={6}
                required
                value={code}
                onChange={(e) =>
                  setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="123456"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-center text-lg font-mono tracking-[0.3em] outline-none focus:border-[var(--text-muted)]"
              />
            </div>

            <button
              type="submit"
              disabled={loading || code.length !== 6}
              className="w-full rounded-xl bg-[var(--accent)] text-[var(--accent-text)] py-2.5 text-sm font-medium hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
            >
              {loading ? "Verifying..." : "Unlock Cygnet"}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
