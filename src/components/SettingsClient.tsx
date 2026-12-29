"use client";

import React, { useEffect, useState } from "react";
import JSZip from "jszip";
import {
  Check,
  Download,
  KeyRound,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  User,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getManilaToday } from "@/lib/manila-time";
import { LogoutButton } from "@/components/LogoutButton";
import type { UserProfile } from "@/lib/types";

interface TotpFactor {
  id: string;
  friendly_name?: string;
  status: string;
  created_at?: string;
}

interface SettingsClientProps {
  userId: string;
  userEmail: string;
  initialProfile: UserProfile | null;
}

export function SettingsClient({
  userId,
  userEmail,
  initialProfile,
}: SettingsClientProps) {
  // Profile & theme
  const [displayName, setDisplayName] = useState(
    initialProfile?.display_name ?? ""
  );
  const [theme, setTheme] = useState<"light" | "dark">(
    initialProfile?.theme ?? "light"
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState("");

  // Password
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState("");
  const [passwordErr, setPasswordErr] = useState("");

  // 2FA management
  const [factors, setFactors] = useState<TotpFactor[]>([]);
  const [loadingFactors, setLoadingFactors] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
  const [enrollFactorId, setEnrollFactorId] = useState("");
  const [enrollQr, setEnrollQr] = useState("");
  const [enrollSecret, setEnrollSecret] = useState("");
  const [enrollCode, setEnrollCode] = useState("");
  const [enrollFriendlyName, setEnrollFriendlyName] = useState(
    "Backup Authenticator"
  );
  const [mfaMsg, setMfaMsg] = useState("");
  const [mfaErr, setMfaErr] = useState("");

  // Export
  const [exporting, setExporting] = useState(false);
  const [exportMsg, setExportMsg] = useState("");

  async function refreshFactors() {
    const supabase = createClient();
    const { data } = await supabase.auth.mfa.listFactors();
    const verified = (data?.totp ?? []).filter((f) => f.status === "verified");
    setFactors(verified as TotpFactor[]);
    setLoadingFactors(false);
  }

  useEffect(() => {
    let active = true;
    async function loadFactors() {
      const supabase = createClient();
      const { data } = await supabase.auth.mfa.listFactors();
      if (!active) return;
      const verified = (data?.totp ?? []).filter(
        (f) => f.status === "verified"
      );
      setFactors(verified as TotpFactor[]);
      setLoadingFactors(false);
    }
    void loadFactors();
    return () => {
      active = false;
    };
  }, []);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg("");

    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem("cygnet-theme", theme);
    } catch {
      // Ignore
    }

    const supabase = createClient();
    const { error } = await supabase.from("profiles").upsert(
      {
        user_id: userId,
        display_name: displayName.trim() || null,
        theme,
      },
      { onConflict: "user_id" }
    );

    setSavingProfile(false);
    setProfileMsg(error ? error.message : "Profile & theme saved.");
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordMsg("");
    setPasswordErr("");

    if (newPassword.length < 8) {
      setPasswordErr("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordErr("Passwords do not match.");
      return;
    }

    setSavingPassword(true);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });
    setSavingPassword(false);

    if (error) {
      setPasswordErr(error.message || "Could not update password.");
    } else {
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMsg("Password updated.");
    }
  }

  async function handleStartAddFactor() {
    setMfaErr("");
    setMfaMsg("");
    setEnrolling(true);

    const supabase = createClient();
    // Clean up any stale unverified factors first
    const { data: existing } = await supabase.auth.mfa.listFactors();
    const stale = (existing?.all ?? []).filter(
      (f) => f.factor_type === "totp" && f.status !== "verified"
    );
    for (const f of stale) {
      await supabase.auth.mfa.unenroll({ factorId: f.id });
    }

    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: enrollFriendlyName.trim() || `Authenticator ${factors.length + 1}`,
    });

    if (error || !data) {
      setMfaErr(error?.message || "Could not start 2FA enrollment.");
      setEnrolling(false);
      return;
    }

    setEnrollFactorId(data.id);
    setEnrollQr(data.totp.qr_code);
    setEnrollSecret(data.totp.secret);
    setEnrollCode("");
  }

  async function handleVerifyNewFactor(e: React.FormEvent) {
    e.preventDefault();
    if (!enrollFactorId || enrollCode.length !== 6) return;
    setMfaErr("");

    const supabase = createClient();
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: enrollFactorId,
      code: enrollCode,
    });

    if (error) {
      setMfaErr(error.message || "Invalid 6-digit code.");
      return;
    }

    setEnrolling(false);
    setEnrollFactorId("");
    setEnrollQr("");
    setEnrollSecret("");
    setEnrollCode("");
    setMfaMsg("Backup authenticator added.");
    await refreshFactors();
  }

  async function handleCancelEnroll() {
    if (enrollFactorId) {
      const supabase = createClient();
      await supabase.auth.mfa.unenroll({ factorId: enrollFactorId });
    }
    setEnrolling(false);
    setEnrollFactorId("");
    setEnrollQr("");
    setEnrollSecret("");
    setEnrollCode("");
  }

  async function handleRemoveFactor(factorId: string) {
    if (factors.length <= 1) {
      setMfaErr(
        "You must keep at least one verified authenticator so you don't lock yourself out."
      );
      return;
    }
    setMfaErr("");
    setMfaMsg("");

    const supabase = createClient();
    const { error } = await supabase.auth.mfa.unenroll({ factorId });
    if (error) {
      setMfaErr(error.message || "Could not remove authenticator.");
      return;
    }
    setMfaMsg("Authenticator removed.");
    await refreshFactors();
  }

  async function handleExportAllData() {
    setExporting(true);
    setExportMsg("Gathering tables and images...");

    try {
      const supabase = createClient();
      const [
        profilesRes,
        workspacesRes,
        pagesRes,
        rowsRes,
        itemsRes,
        birthdaysRes,
        habitsRes,
        habitLogsRes,
        reflectionsRes,
      ] = await Promise.all([
        supabase.from("profiles").select("*"),
        supabase.from("workspaces").select("*"),
        supabase.from("pages").select("*"),
        supabase.from("database_rows").select("*"),
        supabase.from("items").select("*"),
        supabase.from("birthdays").select("*"),
        supabase.from("habits").select("*"),
        supabase.from("habit_logs").select("*"),
        supabase.from("reflections").select("*"),
      ]);

      const zip = new JSZip();
      const exportPayload = {
        exported_at: new Date().toISOString(),
        email: userEmail,
        profiles: profilesRes.data ?? [],
        workspaces: workspacesRes.data ?? [],
        pages: pagesRes.data ?? [],
        database_rows: rowsRes.data ?? [],
        items: itemsRes.data ?? [],
        birthdays: birthdaysRes.data ?? [],
        habits: habitsRes.data ?? [],
        habit_logs: habitLogsRes.data ?? [],
        reflections: reflectionsRes.data ?? [],
      };
      zip.file("data.json", JSON.stringify(exportPayload, null, 2));

      // Recursively list & download all files in private "images" bucket
      const imgFolder = zip.folder("images");
      let imageCount = 0;

      async function collectBucketFiles(prefix: string) {
        const { data: entries } = await supabase.storage
          .from("images")
          .list(prefix, { limit: 1000 });
        if (!entries) return;

        for (const entry of entries) {
          const fullPath = prefix ? `${prefix}/${entry.name}` : entry.name;
          if (entry.id === null) {
            await collectBucketFiles(fullPath);
          } else {
            const { data: blob } = await supabase.storage
              .from("images")
              .download(fullPath);
            if (blob && imgFolder) {
              imgFolder.file(fullPath, blob);
              imageCount += 1;
            }
          }
        }
      }

      await collectBucketFiles("");

      const zipBlob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `cygnet-backup-${getManilaToday()}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setExportMsg(
        `Exported data.json and ${imageCount} ${
          imageCount === 1 ? "image" : "images"
        }.`
      );
    } catch {
      setExportMsg("Export failed. Please try again.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      {/* Profile & Theme */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <User className="h-4 w-4 text-[var(--text-muted)]" />
          <h2 className="text-base font-semibold">Profile &amp; Appearance</h2>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div>
            <label className="block text-xs text-[var(--text-muted)] mb-1">
              Email
            </label>
            <input
              type="text"
              disabled
              value={userEmail}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 px-3.5 py-2 text-sm text-[var(--text-muted)]"
            />
          </div>

          <div>
            <label className="block text-xs text-[var(--text-muted)] mb-1">
              Display name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="little swan"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-[var(--text-muted)] mb-1.5">
              Theme
            </label>
            <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--bg)] p-1">
              {(["light", "dark"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTheme(t)}
                  className={`rounded-lg px-4 py-1.5 text-xs font-medium capitalize cursor-pointer ${
                    theme === t
                      ? "bg-[var(--header)] text-[var(--text)]"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            {profileMsg ? (
              <span className="text-xs text-[var(--success)]">{profileMsg}</span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={savingProfile}
              className="rounded-xl bg-[var(--accent)] text-[var(--accent-text)] px-4 py-2 text-xs font-medium cursor-pointer"
            >
              {savingProfile ? "Saving..." : "Save preferences"}
            </button>
          </div>
        </form>
      </section>

      {/* Change Password */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[var(--text-muted)]" />
          <h2 className="text-base font-semibold">Change Password</h2>
        </div>

        <form onSubmit={handleChangePassword} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 8 chars)"
              className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm outline-none"
            />
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
              className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm outline-none"
            />
          </div>

          {passwordErr && (
            <p className="text-xs text-[var(--danger)]">{passwordErr}</p>
          )}
          {passwordMsg && (
            <p className="text-xs text-[var(--success)]">{passwordMsg}</p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingPassword || !newPassword}
              className="rounded-xl bg-[var(--accent)] text-[var(--accent-text)] px-4 py-2 text-xs font-medium disabled:opacity-50 cursor-pointer"
            >
              {savingPassword ? "Updating..." : "Update password"}
            </button>
          </div>
        </form>
      </section>

      {/* Two-Factor Authentication */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--success)]" />
            <h2 className="text-base font-semibold">
              Two-Factor Authentication
            </h2>
          </div>

          {!enrolling && (
            <button
              type="button"
              onClick={() => void handleStartAddFactor()}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--card-muted)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add backup 2FA
            </button>
          )}
        </div>

        <p className="text-xs text-[var(--text-muted)]">
          At least one verified authenticator must remain active so you never
          lock yourself out of your encrypted data.
        </p>

        {mfaErr && <p className="text-xs text-[var(--danger)]">{mfaErr}</p>}
        {mfaMsg && <p className="text-xs text-[var(--success)]">{mfaMsg}</p>}

        {loadingFactors ? (
          <p className="text-xs text-[var(--text-muted)]">Loading factors...</p>
        ) : (
          <ul className="space-y-2">
            {factors.map((f) => (
              <li
                key={f.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-medium">
                    {f.friendly_name || "Authenticator"}
                  </p>
                  <p className="text-[11px] text-[var(--success)]">Verified</p>
                </div>

                <button
                  type="button"
                  disabled={factors.length <= 1}
                  onClick={() => void handleRemoveFactor(f.id)}
                  title={
                    factors.length <= 1
                      ? "Add a second verified authenticator before removing this one"
                      : "Remove authenticator"
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs hover:text-[var(--danger)] disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}

        {enrolling && (
          <form
            onSubmit={handleVerifyNewFactor}
            className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 space-y-3"
          >
            <input
              type="text"
              value={enrollFriendlyName}
              onChange={(e) => setEnrollFriendlyName(e.target.value)}
              placeholder="Label (e.g. iPad Authenticator)"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs outline-none"
            />
            {enrollQr && (
              <div className="flex flex-col items-center gap-2">
                <div className="rounded-xl bg-white p-2 border border-[var(--border)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={enrollQr}
                    alt="Backup 2FA QR"
                    className="h-36 w-36"
                  />
                </div>
                {enrollSecret && (
                  <p className="text-[11px] font-mono break-all text-[var(--text-muted)]">
                    {enrollSecret}
                  </p>
                )}
              </div>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={enrollCode}
                onChange={(e) =>
                  setEnrollCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="6-digit code"
                className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-sm font-mono text-center outline-none"
              />
              <button
                type="submit"
                disabled={enrollCode.length !== 6}
                className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] text-[var(--accent-text)] px-4 py-1.5 text-xs font-medium disabled:opacity-50 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                Verify
              </button>
              <button
                type="button"
                onClick={() => void handleCancelEnroll()}
                className="rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Export & Logout */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Export &amp; Session</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Download all your tables and private images as a ZIP archive.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleExportAllData()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--card-muted)] disabled:opacity-50 cursor-pointer"
            >
              {exporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              {exporting ? "Exporting..." : "Export all data"}
            </button>
            <LogoutButton />
          </div>
        </div>
        {exportMsg && (
          <p className="text-xs text-[var(--text-muted)]">{exportMsg}</p>
        )}
      </section>
    </div>
  );
}
