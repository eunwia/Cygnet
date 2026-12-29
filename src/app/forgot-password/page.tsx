"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Mail } from "lucide-react";
import { SwanLogo } from "@/components/SwanLogo";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setStatus("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const data = (await res.json()) as { message?: string; error?: string };

      if (!res.ok) {
        setError(data.error || "Unable to send reset link.");
      } else {
        setStatus(
          data.message ||
            "If that email is registered, a password reset link has been sent."
        );
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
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
        <ThemeToggle />
      </header>

      <main className="flex-1 flex items-center justify-center p-5">
        <div className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--card)] p-7 shadow-sm">
          <h1 className="text-xl font-semibold tracking-tight mb-1">
            Reset password
          </h1>
          <p className="text-sm text-[var(--text-muted)] mb-5">
            Enter your account email and we will send a recovery link.
          </p>

          {status && (
            <div className="mb-4 rounded-xl border border-[var(--success)]/30 bg-[var(--success)]/10 px-3.5 py-2.5 text-xs text-[var(--success)]">
              {status}
            </div>
          )}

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
                htmlFor="reset-email"
                className="block text-xs font-medium text-[var(--text-muted)] mb-1.5"
              >
                Email
              </label>
              <div className="relative">
                <Mail
                  className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2"
                  strokeWidth={1.6}
                />
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-9 pr-3 py-2.5 text-sm outline-none focus:border-[var(--text-muted)]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[var(--accent)] text-[var(--accent-text)] py-2.5 text-sm font-medium hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
            >
              {loading ? "Sending..." : "Send reset link"}
            </button>
          </form>

          <div className="mt-5 text-center">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.6} />
              Back to login
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
