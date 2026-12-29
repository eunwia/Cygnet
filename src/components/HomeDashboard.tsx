"use client";

import React, { useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, FolderKanban, Lock, ShieldCheck } from "lucide-react";
import type { Workspace } from "@/lib/types";

interface HomeDashboardProps {
  userEmail: string;
  aal: string;
  workspaces: Workspace[];
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning, little swan";
  if (hour < 17) return "Good afternoon, little swan";
  return "Good evening, little swan";
}

export function HomeDashboard({
  userEmail,
  aal,
  workspaces,
}: HomeDashboardProps) {
  const greeting = useSyncExternalStore(
    () => () => {},
    () => getGreeting(),
    () => "Welcome, little swan"
  );

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6">
        <h2 className="text-2xl font-semibold tracking-tight">{greeting}</h2>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Your private sanctuary is protected with two-factor authentication and
          owner-only Row Level Security.
        </p>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
            <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              Signed in as
            </p>
            <p className="text-sm font-medium mt-1 truncate">{userEmail}</p>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
            <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              2FA Session Level
            </p>
            <p className="text-sm font-medium mt-1 inline-flex items-center gap-1.5 text-[var(--success)]">
              <ShieldCheck className="h-4 w-4" strokeWidth={1.7} />
              {aal.toUpperCase()} verified
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
            <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              Auto-logout
            </p>
            <p className="text-sm font-medium mt-1 inline-flex items-center gap-1.5">
              <Lock
                className="h-3.5 w-3.5 text-[var(--text-muted)]"
                strokeWidth={1.7}
              />
              30 min inactivity
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <FolderKanban
              className="h-4 w-4 text-[var(--text-muted)]"
              strokeWidth={1.7}
            />
            <h3 className="text-base font-semibold tracking-tight">
              Your Workspaces
            </h3>
          </div>
          <Link
            href="/workspaces"
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
          >
            Manage
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.7} />
          </Link>
        </div>

        {workspaces.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            No workspaces yet.{" "}
            <Link href="/workspaces" className="underline text-[var(--text)]">
              Create your first workspace
            </Link>
            .
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {workspaces.map((ws) => (
              <Link
                key={ws.id}
                href={`/workspaces/${ws.id}`}
                className="group flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 hover:bg-[var(--card-muted)] transition-colors"
              >
                <span
                  className="h-9 w-9 rounded-xl border border-black/10 flex items-center justify-center text-base shrink-0"
                  style={{ backgroundColor: ws.color }}
                >
                  {ws.emoji || "🦢"}
                </span>
                <span className="font-medium text-sm truncate group-hover:underline">
                  {ws.name}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
