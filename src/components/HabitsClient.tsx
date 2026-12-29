"use client";

import React, { useMemo, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Pencil,
  Plus,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  computeHabitStreaks,
  formatMonthTitle,
  getManilaToday,
  getMonthDays,
} from "@/lib/manila-time";
import type { Habit, HabitLog } from "@/lib/types";

const HABIT_EMOJIS = ["💧", "🏃‍♀️", "📖", "🧘‍♀️", "💊", "🥗", "🛏️", "✍️", "🌿", "✨"];

interface HabitsClientProps {
  userId: string;
  initialHabits: Habit[];
  initialLogs: HabitLog[];
}

export function HabitsClient({
  userId,
  initialHabits,
  initialLogs,
}: HabitsClientProps) {
  const today = useMemo(() => getManilaToday(), []);
  const [habits, setHabits] = useState<Habit[]>(initialHabits);
  const [logs, setLogs] = useState<HabitLog[]>(initialLogs);
  const [error, setError] = useState("");

  // Month selector for monthly matrix
  const [monthAnchor, setMonthAnchor] = useState(() => ({
    year: Number(today.slice(0, 4)),
    month: Number(today.slice(5, 7)),
  }));

  // Create form
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmoji, setNewEmoji] = useState("✨");
  const [creating, setCreating] = useState(false);

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmoji, setEditEmoji] = useState("");

  // Archived toggle
  const [showArchived, setShowArchived] = useState(false);

  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived),
    [habits]
  );
  const archivedHabits = useMemo(
    () => habits.filter((h) => h.archived),
    [habits]
  );

  // Map habitId -> Set<done_on>
  const logsByHabit = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const log of logs) {
      let set = map.get(log.habit_id);
      if (!set) {
        set = new Set<string>();
        map.set(log.habit_id, set);
      }
      set.add(log.done_on);
    }
    return map;
  }, [logs]);

  const monthDays = useMemo(
    () => getMonthDays(monthAnchor.year, monthAnchor.month),
    [monthAnchor.year, monthAnchor.month]
  );

  function shiftMonth(delta: -1 | 1) {
    setMonthAnchor((prev) => {
      const dt = new Date(Date.UTC(prev.year, prev.month - 1 + delta, 1));
      return {
        year: dt.getUTCFullYear(),
        month: dt.getUTCMonth() + 1,
      };
    });
  }

  async function handleCreateHabit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed || creating) return;

    setCreating(true);
    setError("");

    try {
      const supabase = createClient();
      const { data, error: err } = await supabase
        .from("habits")
        .insert({
          user_id: userId,
          name: trimmed,
          emoji: newEmoji.trim() || null,
          archived: false,
        })
        .select("id, user_id, name, emoji, archived, created_at")
        .single();

      if (err || !data) {
        setError(err?.message || "Could not create habit.");
        setCreating(false);
        return;
      }

      setHabits((prev) => [...prev, data as Habit]);
      setNewName("");
      setNewEmoji("✨");
      setShowCreate(false);
    } catch {
      setError("Network error while creating habit.");
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveEdit(habitId: string) {
    const trimmed = editName.trim();
    if (!trimmed) return;
    const previous = habits;
    setHabits((prev) =>
      prev.map((h) =>
        h.id === habitId
          ? { ...h, name: trimmed, emoji: editEmoji.trim() || null }
          : h
      )
    );
    setEditingId(null);

    try {
      const supabase = createClient();
      const { error: err } = await supabase
        .from("habits")
        .update({ name: trimmed, emoji: editEmoji.trim() || null })
        .eq("id", habitId);
      if (err) {
        setHabits(previous);
        setError(err.message || "Could not update habit.");
      }
    } catch {
      setHabits(previous);
      setError("Network error while updating habit.");
    }
  }

  async function handleToggleArchive(habit: Habit) {
    const nextArchived = !habit.archived;
    const previous = habits;
    setHabits((prev) =>
      prev.map((h) =>
        h.id === habit.id ? { ...h, archived: nextArchived } : h
      )
    );

    try {
      const supabase = createClient();
      const { error: err } = await supabase
        .from("habits")
        .update({ archived: nextArchived })
        .eq("id", habit.id);
      if (err) {
        setHabits(previous);
        setError(err.message || "Could not update habit.");
      }
    } catch {
      setHabits(previous);
      setError("Network error while updating habit.");
    }
  }

  async function handleToggleLog(habitId: string, dateStr: string) {
    const isDone = logsByHabit.get(habitId)?.has(dateStr) ?? false;
    const previous = logs;

    if (isDone) {
      setLogs((prev) =>
        prev.filter((l) => !(l.habit_id === habitId && l.done_on === dateStr))
      );
    } else {
      setLogs((prev) => [
        ...prev,
        { habit_id: habitId, user_id: userId, done_on: dateStr },
      ]);
    }

    try {
      const supabase = createClient();
      if (isDone) {
        const { error: err } = await supabase
          .from("habit_logs")
          .delete()
          .eq("habit_id", habitId)
          .eq("done_on", dateStr);
        if (err) {
          setLogs(previous);
          setError(err.message || "Could not uncheck habit.");
        }
      } else {
        const { error: err } = await supabase
          .from("habit_logs")
          .insert({ habit_id: habitId, user_id: userId, done_on: dateStr });
        if (err) {
          setLogs(previous);
          setError(err.message || "Could not check off habit.");
        }
      }
    } catch {
      setLogs(previous);
      setError("Network error while updating habit log.");
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Habits</h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Daily check-offs and streaks in Asia/Manila time ({today}).
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] text-[var(--accent-text)] px-4 py-2 text-xs font-medium hover:opacity-90 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          New habit
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger)]/10 px-4 py-2.5 text-xs text-[var(--danger)] flex items-center justify-between"
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError("")} className="cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Create Habit Form */}
      {showCreate && (
        <form
          onSubmit={handleCreateHabit}
          className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-[90px_1fr] gap-2.5">
            <input
              type="text"
              maxLength={8}
              value={newEmoji}
              onChange={(e) => setNewEmoji(e.target.value)}
              placeholder="✨"
              aria-label="Habit emoji"
              className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-center outline-none"
            />
            <input
              type="text"
              required
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Drink 2L water, Read 20 mins"
              className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {HABIT_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setNewEmoji(em)}
                className={`rounded-lg px-2 py-1 text-sm border cursor-pointer ${
                  newEmoji === em
                    ? "border-[var(--text)] bg-[var(--header)]"
                    : "border-transparent hover:bg-[var(--card-muted)]"
                }`}
              >
                {em}
              </button>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-xl border border-[var(--border)] px-3.5 py-1.5 text-xs hover:bg-[var(--card-muted)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating || !newName.trim()}
              className="rounded-xl bg-[var(--accent)] text-[var(--accent-text)] px-4 py-1.5 text-xs font-medium disabled:opacity-50 cursor-pointer"
            >
              {creating ? "Adding..." : "Add habit"}
            </button>
          </div>
        </form>
      )}

      {/* Today's Check-off List */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-3">
        <h3 className="text-sm font-semibold">Today&apos;s Check-off</h3>

        {activeHabits.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)] py-4 text-center">
            No active habits yet. Add one above to start tracking streaks.
          </p>
        ) : (
          <ul className="space-y-2">
            {activeHabits.map((habit) => {
              const doneSet = logsByHabit.get(habit.id) ?? new Set<string>();
              const doneToday = doneSet.has(today);
              const streaks = computeHabitStreaks(doneSet, today);
              const isEditing = editingId === habit.id;

              return (
                <li
                  key={habit.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3"
                >
                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSaveEdit(habit.id);
                      }}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <input
                        type="text"
                        maxLength={8}
                        value={editEmoji}
                        onChange={(e) => setEditEmoji(e.target.value)}
                        className="w-14 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2 py-1 text-sm text-center outline-none"
                      />
                      <input
                        type="text"
                        required
                        autoFocus
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="flex-1 min-w-[140px] rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1 text-sm outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-[var(--accent)] text-[var(--accent-text)] px-3 py-1 text-xs font-medium cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => void handleToggleLog(habit.id, today)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <span
                          className={`h-6 w-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                            doneToday
                              ? "bg-[var(--success)] border-[var(--success)] text-white"
                              : "border-[var(--border)] bg-[var(--card)]"
                          }`}
                        >
                          {doneToday && (
                            <Check className="h-4 w-4" strokeWidth={2.5} />
                          )}
                        </span>
                        <span className="text-base shrink-0">
                          {habit.emoji || "✨"}
                        </span>
                        <span
                          className={`text-sm font-medium truncate ${
                            doneToday ? "text-[var(--text-muted)]" : ""
                          }`}
                        >
                          {habit.name}
                        </span>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          title={`Longest streak: ${streaks.longest} days`}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--card)] px-2.5 py-0.5 text-[11px] font-medium"
                        >
                          <Flame
                            className={`h-3 w-3 ${
                              streaks.current > 0
                                ? "text-[#D97742]"
                                : "text-[var(--text-muted)]"
                            }`}
                          />
                          {streaks.current}d
                          <span className="hidden sm:inline text-[var(--text-muted)] font-normal">
                            (best {streaks.longest}d)
                          </span>
                        </span>

                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(habit.id);
                            setEditName(habit.name);
                            setEditEmoji(habit.emoji ?? "");
                          }}
                          aria-label="Edit habit"
                          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--card-muted)] hover:text-[var(--text)] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleArchive(habit)}
                          aria-label="Archive habit"
                          title="Archive habit"
                          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--card-muted)] hover:text-[var(--text)] cursor-pointer"
                        >
                          <Archive className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Monthly Matrix View */}
      {activeHabits.length > 0 && (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Monthly View</h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="rounded-lg border border-[var(--border)] p-1 hover:bg-[var(--card-muted)] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-xs font-medium min-w-[115px] text-center">
                {formatMonthTitle(monthAnchor.year, monthAnchor.month)}
              </span>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="rounded-lg border border-[var(--border)] p-1 hover:bg-[var(--card-muted)] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto pb-1">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-[var(--card)] pr-3 py-1.5 text-left font-medium text-[var(--text-muted)] min-w-[130px]">
                    Habit
                  </th>
                  {monthDays.map((d) => {
                    const dayNum = Number(d.slice(8, 10));
                    const isToday = d === today;
                    return (
                      <th
                        key={d}
                        className={`px-0.5 py-1.5 text-center font-normal min-w-[24px] ${
                          isToday
                            ? "font-semibold text-[var(--text)] underline"
                            : "text-[var(--text-muted)]"
                        }`}
                      >
                        {dayNum}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {activeHabits.map((habit) => {
                  const doneSet = logsByHabit.get(habit.id) ?? new Set<string>();
                  return (
                    <tr
                      key={habit.id}
                      className="border-t border-[var(--border)]/60"
                    >
                      <td className="sticky left-0 z-10 bg-[var(--card)] pr-3 py-2 font-medium truncate max-w-[160px]">
                        {habit.emoji ? `${habit.emoji} ` : ""}
                        {habit.name}
                      </td>
                      {monthDays.map((d) => {
                        const checked = doneSet.has(d);
                        const isToday = d === today;
                        return (
                          <td key={d} className="px-0.5 py-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => void handleToggleLog(habit.id, d)}
                              aria-label={`${habit.name} on ${d}`}
                              className={`h-5 w-5 rounded-md border inline-flex items-center justify-center transition-colors cursor-pointer ${
                                checked
                                  ? "bg-[var(--success)] border-[var(--success)] text-white"
                                  : isToday
                                    ? "border-[var(--text-muted)] bg-[var(--bg)]"
                                    : "border-[var(--border)] bg-[var(--bg)]/50 hover:bg-[var(--card-muted)]"
                              }`}
                            >
                              {checked && (
                                <Check className="h-3 w-3" strokeWidth={2.5} />
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Archived Habits */}
      {archivedHabits.length > 0 && (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
          <button
            type="button"
            onClick={() => setShowArchived((prev) => !prev)}
            className="w-full flex items-center justify-between text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <span>Archived habits ({archivedHabits.length})</span>
            <span>{showArchived ? "Hide" : "Show"}</span>
          </button>

          {showArchived && (
            <ul className="mt-3 space-y-2">
              {archivedHabits.map((h) => (
                <li
                  key={h.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs"
                >
                  <span className="truncate text-[var(--text-muted)]">
                    {h.emoji ? `${h.emoji} ` : ""}
                    {h.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleToggleArchive(h)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 hover:bg-[var(--card-muted)] cursor-pointer"
                  >
                    <ArchiveRestore className="h-3.5 w-3.5" />
                    Unarchive
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
