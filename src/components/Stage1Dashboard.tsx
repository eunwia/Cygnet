"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import { CheckCircle2, Lock, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { SwanLogo } from "@/components/SwanLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LogoutButton } from "@/components/LogoutButton";
import { InactivityGuard } from "@/components/InactivityGuard";

interface PrivateNote {
  id: string;
  content: string;
  created_at: string;
}

interface Stage1DashboardProps {
  userEmail: string;
  userId: string;
  aal: string;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning, little swan";
  if (hour < 17) return "Good afternoon, little swan";
  return "Good evening, little swan";
}

export function Stage1Dashboard({
  userEmail,
  userId,
  aal,
}: Stage1DashboardProps) {
  const greeting = useSyncExternalStore(
    () => () => {},
    () => getGreeting(),
    () => "Welcome, little swan"
  );
  const [notes, setNotes] = useState<PrivateNote[]>([]);
  const [newNote, setNewNote] = useState("");
  const [loadingNotes, setLoadingNotes] = useState(true);
  const [noteError, setNoteError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadNotes() {
      try {
        const supabase = createClient();
        const { data, error } = await supabase
          .from("private_notes")
          .select("id, content, created_at")
          .order("created_at", { ascending: false });

        if (!active) return;
        if (error) {
          setNoteError(
            "Could not load private_notes. Did you run 001_stage1_security.sql in Supabase?"
          );
        } else {
          setNotes(data ?? []);
        }
      } catch {
        if (active) setNoteError("Unable to connect to Supabase.");
      } finally {
        if (active) setLoadingNotes(false);
      }
    }
    void loadNotes();
    return () => {
      active = false;
    };
  }, []);

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newNote.trim();
    if (!trimmed) return;

    setSaving(true);
    setNoteError("");

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("private_notes")
        .insert({ content: trimmed, user_id: userId })
        .select("id, content, created_at")
        .single();

      if (error) {
        setNoteError(error.message);
      } else if (data) {
        setNotes((prev) => [data, ...prev]);
        setNewNote("");
      }
    } catch {
      setNoteError("Failed to save note.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteNote(id: string) {
    const supabase = createClient();
    const { error } = await supabase
      .from("private_notes")
      .delete()
      .eq("id", id);

    if (!error) {
      setNotes((prev) => prev.filter((n) => n.id !== id));
    }
  }

  return (
    <InactivityGuard>
      <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
        <header className="w-full bg-[var(--header)] border-b border-[var(--border)] px-5 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <SwanLogo size={24} />
            <span className="font-medium tracking-tight text-base">Cygnet</span>
            <span className="hidden sm:inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--card)] px-2.5 py-0.5 text-[11px] text-[var(--text-muted)]">
              Stage 1 · Security
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LogoutButton />
          </div>
        </header>

        <main className="flex-1 w-full max-w-3xl mx-auto px-5 py-8 space-y-6">
          {/* Greeting */}
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6">
            <h1 className="text-2xl font-semibold tracking-tight">
              {greeting}
            </h1>
            <p className="text-sm text-[var(--text-muted)] mt-1">
              Your private space is locked with password + two-factor
              authentication and Row Level Security.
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
                  <Lock className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.7} />
                  30 min inactivity
                </p>
              </div>
            </div>
          </section>

          {/* RLS Verification Test Card */}
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-base font-semibold tracking-tight">
                  RLS Security Check (private_notes)
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Only your user ID with completed 2FA (AAL2) can read or write
                  rows here.
                </p>
              </div>
              <CheckCircle2
                className="h-5 w-5 text-[var(--success)] shrink-0"
                strokeWidth={1.6}
              />
            </div>

            {noteError && (
              <div className="mb-4 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger)]/10 px-3.5 py-2.5 text-xs text-[var(--danger)]">
                {noteError}
              </div>
            )}

            <form onSubmit={handleAddNote} className="flex gap-2 mb-4">
              <input
                type="text"
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder="Write a secret test note..."
                className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm outline-none focus:border-[var(--text-muted)]"
              />
              <button
                type="submit"
                disabled={saving || !newNote.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] text-[var(--accent-text)] px-4 py-2 text-sm font-medium hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
              >
                <Plus className="h-4 w-4" strokeWidth={1.7} />
                Save
              </button>
            </form>

            {loadingNotes ? (
              <p className="text-xs text-[var(--text-muted)]">Loading...</p>
            ) : notes.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No test notes yet. Add one above to verify your AAL2 database
                write &amp; read.
              </p>
            ) : (
              <ul className="space-y-2">
                {notes.map((note) => (
                  <li
                    key={note.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm"
                  >
                    <span className="break-words">{note.content}</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteNote(note.id)}
                      aria-label="Delete note"
                      className="text-[var(--text-muted)] hover:text-[var(--danger)] p-1 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.6} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </main>
      </div>
    </InactivityGuard>
  );
}
