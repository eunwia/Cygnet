"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { SwanLogo } from "@/components/SwanLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LogoutButton } from "@/components/LogoutButton";

export default function MfaSetupPage() {
  const router = useRouter();
  const [factorId, setFactorId] = useState("");
  const [qrCode, setQrCode] = useState("");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const enrollPromiseRef = useRef<Promise<{
    id: string;
    qr_code: string;
    secret: string;
  }> | null>(null);

  useEffect(() => {
    let active = true;

    async function enrollOnce() {
      const supabase = createClient();

      // Clean up any stale unverified TOTP factors (Supabase puts unverified factors in `all`, not `totp`)
      const { data: existing } = await supabase.auth.mfa.listFactors();
      if (existing?.totp?.some((f) => f.status === "verified")) {
        router.replace("/mfa-verify");
        return { id: "", qr_code: "", secret: "" };
      }

      const staleFactors = (existing?.all ?? []).filter(
        (f) => f.factor_type === "totp" && f.status !== "verified"
      );
      for (const factor of staleFactors) {
        await supabase.auth.mfa.unenroll({ factorId: factor.id });
      }

      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "Cygnet Authenticator",
      });

      if (enrollError || !data) {
        throw new Error(
          enrollError?.message ||
            "Could not start authenticator setup. Please refresh."
        );
      }

      return {
        id: data.id,
        qr_code: data.totp.qr_code,
        secret: data.totp.secret,
      };
    }

    async function initEnroll() {
      try {
        if (!enrollPromiseRef.current) {
          enrollPromiseRef.current = enrollOnce();
        }
        const result = await enrollPromiseRef.current;
        if (!active) return;

        setFactorId(result.id);
        setQrCode(result.qr_code);
        setSecret(result.secret);
        setLoading(false);
      } catch (err) {
        enrollPromiseRef.current = null;
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to initialize 2FA setup."
          );
          setLoading(false);
        }
      }
    }

    void initEnroll();
    return () => {
      active = false;
    };
  }, [router]);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setVerifying(true);

    try {
      const res = await fetch("/api/auth/mfa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ factorId, code }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        next?: string;
        error?: string;
      };

      if (!res.ok) {
        setError(data.error || "Invalid code. Please try again.");
        setVerifying(false);
        return;
      }

      router.replace(data.next || "/");
      router.refresh();
    } catch {
      setError("Network error while verifying code.");
      setVerifying(false);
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
        <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--card)] p-7 shadow-sm">
          <div className="flex flex-col items-center text-center mb-5">
            <div className="h-11 w-11 rounded-2xl bg-[var(--header)] border border-[var(--border)] flex items-center justify-center mb-3">
              <ShieldCheck className="h-5 w-5" strokeWidth={1.6} />
            </div>
            <h1 className="text-xl font-semibold tracking-tight">
              Set up two-factor authentication
            </h1>
            <p className="text-sm text-[var(--text-muted)] mt-1">
              Scan this QR code with your authenticator app (1Password, Google
              Authenticator, Authy, or Apple Passwords).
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

          {loading ? (
            <div className="py-10 text-center text-sm text-[var(--text-muted)]">
              Generating your private QR code...
            </div>
          ) : (
            <>
              <div className="flex flex-col items-center gap-3 mb-5">
                {qrCode && (
                  <div className="rounded-2xl bg-white p-3 border border-[var(--border)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrCode}
                      alt="Two-factor authentication QR code"
                      className="h-44 w-44"
                    />
                  </div>
                )}

                {secret && (
                  <div className="w-full rounded-xl bg-[var(--card-muted)] border border-[var(--border)] px-3 py-2 text-center">
                    <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] mb-0.5">
                      Or enter secret key manually
                    </p>
                    <code className="text-xs font-mono break-all select-all">
                      {secret}
                    </code>
                  </div>
                )}
              </div>

              <form onSubmit={handleVerify} className="space-y-4">
                <div>
                  <label
                    htmlFor="totp-code"
                    className="block text-xs font-medium text-[var(--text-muted)] mb-1.5"
                  >
                    6-digit verification code
                  </label>
                  <input
                    id="totp-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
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
                  disabled={verifying || code.length !== 6}
                  className="w-full rounded-xl bg-[var(--accent)] text-[var(--accent-text)] py-2.5 text-sm font-medium hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
                >
                  {verifying ? "Verifying..." : "Enable 2FA & Enter Cygnet"}
                </button>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
