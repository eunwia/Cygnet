"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  BookHeart,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  DRAFT_PREFIX,
  registerPendingSaveHandler,
} from "@/lib/drafts";
import {
  formatMonthTitle,
  formatReadableDate,
  getManilaToday,
  getMonthGrid,
} from "@/lib/manila-time";
import type { Reflection } from "@/lib/types";

const MOODS = [
  "✨ Grateful",
  "🌿 Calm",
  "☀️ Energized",
  "🌸 Happy",
  "💭 Reflective",
  "😴 Tired",
  "🌧️ Overwhelmed",
];

const PROMPTS = [
  "What brought me a quiet moment of peace today?",
  "One small win I want to remember from today:",
  "What is weighing on my mind, and what can wait until tomorrow?",
  "Three things I noticed or appreciated today:",
  "How did I take care of myself today?",
];

interface ReflectionDraft {
  mood: string | null;
  prompt: string | null;
  body: string;
}

function draftKey(entryDate: string): string {
  return `${DRAFT_PREFIX}reflection-${entryDate}`;
}

function readReflectionDraft(entryDate: string): ReflectionDraft | null {
  try {
    const raw = localStorage.getItem(draftKey(entryDate));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ReflectionDraft>;
    if (typeof parsed.body === "string") {
      return {
        mood: parsed.mood ?? null,
        prompt: parsed.prompt ?? null,
        body: parsed.body,
      };
    }
    return null;
  } catch {
    return null;
  }
}

interface ReflectionClientProps {
  userId: string;
  initialEntries: Reflection[];
  initialDate?: string;
}

export function ReflectionClient({
  userId,
  initialEntries,
  initialDate,
}: ReflectionClientProps) {
  const today = useMemo(() => getManilaToday(), []);
  const [entries, setEntries] = useState<Reflection[]>(initialEntries);
  const [selectedDate, setSelectedDate] = useState<string>(
    initialDate || today
  );
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const d = initialDate || today;
    return {
      year: Number(d.slice(0, 4)),
      month: Number(d.slice(5, 7)),
    };
  });

  const monthGrid = useMemo(
    () => getMonthGrid(calendarMonth.year, calendarMonth.month),
    [calendarMonth.year, calendarMonth.month]
  );

  const entryDates = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) {
      if (e.body.trim() || e.mood || e.prompt) {
        set.add(e.entry_date);
      }
    }
    return set;
  }, [entries]);

  function shiftCalendarMonth(delta: -1 | 1) {
    setCalendarMonth((prev) => {
      const dt = new Date(Date.UTC(prev.year, prev.month - 1 + delta, 1));
      return {
        year: dt.getUTCFullYear(),
        month: dt.getUTCMonth() + 1,
      };
    });
  }

  const existingEntry = useMemo(
    () => entries.find((e) => e.entry_date === selectedDate) ?? null,
    [entries, selectedDate]
  );

  const [mood, setMood] = useState<string | null>(
    () => readReflectionDraft(selectedDate)?.mood ?? existingEntry?.mood ?? null
  );
  const [prompt, setPrompt] = useState<string>(
    () =>
      readReflectionDraft(selectedDate)?.prompt ??
      existingEntry?.prompt ??
      ""
  );
  const [body, setBody] = useState<string>(
    () => readReflectionDraft(selectedDate)?.body ?? existingEntry?.body ?? ""
  );
  const [saveStatus, setSaveStatus] = useState<
    "saved" | "saving" | "unsaved" | "error"
  >(() => (readReflectionDraft(selectedDate) ? "unsaved" : "saved"));
  const [saveError, setSaveError] = useState("");

  const latestRef = useRef({
    entryDate: selectedDate,
    mood,
    prompt,
    body,
  });
  const dirtyRef = useRef(Boolean(readReflectionDraft(selectedDate)));
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const persistNow = useCallback(async (): Promise<boolean> => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const { entryDate, mood: m, prompt: p, body: b } = latestRef.current;
    setSaveStatus("saving");
    setSaveError("");

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("reflections")
        .upsert(
          {
            user_id: userId,
            entry_date: entryDate,
            mood: m,
            prompt: p.trim() || null,
            body: b,
          },
          { onConflict: "user_id,entry_date" }
        )
        .select("id, user_id, entry_date, mood, prompt, body, created_at")
        .single();

      if (error || !data) {
        setSaveStatus("error");
        setSaveError(error?.message || "Could not save reflection.");
        return false;
      }

      dirtyRef.current = false;
      try {
        localStorage.removeItem(draftKey(entryDate));
      } catch {
        // Ignore storage errors
      }

      const saved = data as Reflection;
      setEntries((prev) => {
        const idx = prev.findIndex((e) => e.entry_date === saved.entry_date);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = saved;
          return copy;
        }
        return [saved, ...prev].sort((a, b) =>
          b.entry_date.localeCompare(a.entry_date)
        );
      });
      setSaveStatus("saved");
      return true;
    } catch {
      setSaveStatus("error");
      setSaveError("Network error while saving.");
      return false;
    }
  }, [userId]);

  useEffect(() => {
    return registerPendingSaveHandler(async () => {
      if (!dirtyRef.current) return true;
      return await persistNow();
    });
  }, [persistNow]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  function scheduleSave(next: {
    mood: string | null;
    prompt: string;
    body: string;
  }) {
    latestRef.current = {
      entryDate: selectedDate,
      mood: next.mood,
      prompt: next.prompt,
      body: next.body,
    };
    dirtyRef.current = true;

    try {
      localStorage.setItem(
        draftKey(selectedDate),
        JSON.stringify({
          mood: next.mood,
          prompt: next.prompt,
          body: next.body,
        })
      );
    } catch {
      // Ignore storage errors
    }

    setSaveStatus("unsaved");
    setSaveError("");

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      void persistNow();
    }, 700);
  }

  async function switchDate(nextDate: string) {
    if (nextDate === selectedDate) return;
    if (dirtyRef.current) {
      await persistNow();
    }
    setSelectedDate(nextDate);
    setCalendarMonth({
      year: Number(nextDate.slice(0, 4)),
      month: Number(nextDate.slice(5, 7)),
    });
    const draft = readReflectionDraft(nextDate);
    const entry = entries.find((e) => e.entry_date === nextDate) ?? null;

    const nextMood = draft?.mood ?? entry?.mood ?? null;
    const nextPrompt = draft?.prompt ?? entry?.prompt ?? "";
    const nextBody = draft?.body ?? entry?.body ?? "";

    setMood(nextMood);
    setPrompt(nextPrompt);
    setBody(nextBody);
    latestRef.current = {
      entryDate: nextDate,
      mood: nextMood,
      prompt: nextPrompt,
      body: nextBody,
    };
    dirtyRef.current = Boolean(draft);
    setSaveStatus(draft ? "unsaved" : "saved");
    setSaveError("");
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-5 items-start">
      {/* Main Reflection Editor */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border)]">
          <div className="flex items-center gap-2.5">
            <BookHeart className="h-5 w-5 text-[var(--text-muted)]" />
            <div>
              <h2 className="text-lg font-semibold tracking-tight">
                {formatReadableDate(selectedDate)}
                {selectedDate === today && (
                  <span className="ml-2 rounded-full bg-[var(--header)] px-2 py-0.5 text-[11px] font-normal">
                    Today (Manila)
                  </span>
                )}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                One private reflection per day
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) void switchDate(e.target.value);
              }}
              className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs outline-none"
            />
            {saveStatus === "saving" && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-xs text-[var(--text-muted)]">
                <Loader2 className="h-3 w-3 animate-spin" />
                Saving...
              </span>
            )}
            {saveStatus === "unsaved" && (
              <span className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-xs text-[var(--text-muted)]">
                Unsaved
              </span>
            )}
            {saveStatus === "saved" && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-xs text-[var(--success)]">
                <Check className="h-3 w-3" />
                Saved
              </span>
            )}
            {saveStatus === "error" && (
              <button
                type="button"
                onClick={() => void persistNow()}
                title={saveError}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--danger)]/30 bg-[var(--danger)]/10 px-2.5 py-1 text-xs text-[var(--danger)] cursor-pointer"
              >
                <AlertCircle className="h-3 w-3" />
                Retry
                <RefreshCw className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        {/* Mood Selector */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-[var(--text-muted)]">Mood</p>
          <div className="flex flex-wrap gap-1.5">
            {MOODS.map((m) => {
              const active = mood === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    const nextMood = active ? null : m;
                    setMood(nextMood);
                    scheduleSave({ mood: nextMood, prompt, body });
                  }}
                  className={`rounded-full border px-3 py-1 text-xs transition-colors cursor-pointer ${
                    active
                      ? "border-[var(--text)] bg-[var(--header)] font-medium"
                      : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] hover:bg-[var(--card-muted)]"
                  }`}
                >
                  {m}
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Prompt */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--text-muted)] inline-flex items-center gap-1">
              <Sparkles className="h-3.5 w-3.5" />
              Prompt (optional)
            </p>
            <button
              type="button"
              onClick={() => {
                const next =
                  PROMPTS[Math.floor(Math.random() * PROMPTS.length)];
                setPrompt(next);
                scheduleSave({ mood, prompt: next, body });
              }}
              className="text-xs text-[var(--text-muted)] hover:text-[var(--text)] underline cursor-pointer"
            >
              Suggest prompt
            </button>
          </div>
          <input
            type="text"
            value={prompt}
            onChange={(e) => {
              const next = e.target.value;
              setPrompt(next);
              scheduleSave({ mood, prompt: next, body });
            }}
            placeholder="Write or pick an optional reflection prompt..."
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm outline-none focus:border-[var(--text-muted)]"
          />
        </div>

        {/* Body */}
        <div>
          <textarea
            rows={10}
            value={body}
            onChange={(e) => {
              const next = e.target.value;
              setBody(next);
              scheduleSave({ mood, prompt, body: next });
            }}
            placeholder="Write freely..."
            className="w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4 text-sm leading-relaxed outline-none focus:border-[var(--text-muted)] resize-y"
          />
        </div>
      </section>

      {/* Calendar & Past Entries */}
      <aside className="space-y-4">
        {/* Calendar Date Picker */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <CalendarDays className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
              <h3 className="text-sm font-semibold truncate">
                {formatMonthTitle(calendarMonth.year, calendarMonth.month)}
              </h3>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {(selectedDate !== today ||
                calendarMonth.year !== Number(today.slice(0, 4)) ||
                calendarMonth.month !== Number(today.slice(5, 7))) && (
                <button
                  type="button"
                  onClick={() => {
                    setCalendarMonth({
                      year: Number(today.slice(0, 4)),
                      month: Number(today.slice(5, 7)),
                    });
                    void switchDate(today);
                  }}
                  className="rounded-lg px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--card-muted)] transition-colors cursor-pointer"
                >
                  Today
                </button>
              )}
              <button
                type="button"
                onClick={() => shiftCalendarMonth(-1)}
                aria-label="Previous month"
                className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-1 text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--card-muted)] transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => shiftCalendarMonth(1)}
                aria-label="Next month"
                className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-1 text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--card-muted)] transition-colors cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-[var(--text-muted)]">
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((wd) => (
              <div key={wd} className="py-0.5">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {monthGrid.map(({ date, inMonth }) => {
              const isSelected = date === selectedDate;
              const isToday = date === today;
              const hasEntry = entryDates.has(date);
              const dayNum = Number(date.slice(8, 10));

              return (
                <button
                  key={date}
                  type="button"
                  onClick={() => void switchDate(date)}
                  aria-label={formatReadableDate(date)}
                  title={formatReadableDate(date)}
                  className={`relative flex flex-col items-center justify-center rounded-lg py-1.5 text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? "border border-[var(--text)] bg-[var(--header)] font-semibold"
                      : isToday
                        ? "border border-[var(--text-muted)] bg-[var(--bg)] font-medium"
                        : "border border-transparent hover:bg-[var(--card-muted)]"
                  } ${!inMonth ? "opacity-40" : ""}`}
                >
                  <span>{dayNum}</span>
                  <span
                    className={`mt-0.5 h-1 w-1 rounded-full ${
                      hasEntry
                        ? isSelected
                          ? "bg-[var(--text)]"
                          : "bg-[var(--success)]"
                        : "bg-transparent"
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Past Entries */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Past Entries</h3>
            {selectedDate !== today && (
              <button
                type="button"
                onClick={() => void switchDate(today)}
                className="text-xs underline text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                Jump to today
              </button>
            )}
          </div>

          {entries.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-4 text-center">
              No reflections yet.
            </p>
          ) : (
            <ul className="space-y-1.5 max-h-[320px] overflow-y-auto pr-0.5">
              {entries.map((entry) => {
                const active = entry.entry_date === selectedDate;
                return (
                  <li key={entry.id}>
                    <button
                      type="button"
                      onClick={() => void switchDate(entry.entry_date)}
                      className={`w-full text-left rounded-xl border px-3 py-2.5 transition-colors cursor-pointer ${
                        active
                          ? "border-[var(--text)] bg-[var(--header)]"
                          : "border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--card-muted)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium">
                          {formatReadableDate(entry.entry_date)}
                        </span>
                        {entry.mood && (
                          <span className="text-[11px] truncate">
                            {entry.mood}
                          </span>
                        )}
                      </div>
                      {entry.body && (
                        <p className="text-[11px] text-[var(--text-muted)] truncate mt-1">
                          {entry.body}
                        </p>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
