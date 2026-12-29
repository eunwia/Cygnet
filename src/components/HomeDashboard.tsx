"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Cake,
  CalendarDays,
  Check,
  CheckSquare,
  Clock,
  Flame,
  FolderKanban,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  computeHabitStreaks,
  formatManilaTime,
  formatReadableDate,
  getManilaHour,
  getManilaToday,
  getNextBirthdayOccurrence,
  toManilaDateString,
} from "@/lib/manila-time";
import type {
  Birthday,
  Habit,
  HabitLog,
  ScheduleItem,
  Workspace,
} from "@/lib/types";

interface HomeDashboardProps {
  userId: string;
  workspaces: Workspace[];
  initialItems: ScheduleItem[];
  initialHabits: Habit[];
  initialLogs: HabitLog[];
  initialBirthdays: Birthday[];
}

function getManilaGreeting(): string {
  const hour = getManilaHour();
  if (hour < 12) return "Good morning, little swan";
  if (hour < 17) return "Good afternoon, little swan";
  return "Good evening, little swan";
}

export function HomeDashboard({
  userId,
  workspaces,
  initialItems,
  initialHabits,
  initialLogs,
  initialBirthdays,
}: HomeDashboardProps) {
  const greeting = useSyncExternalStore(
    () => () => {},
    () => getManilaGreeting(),
    () => "Welcome, little swan"
  );

  const today = useMemo(() => getManilaToday(), []);
  const [items, setItems] = useState<ScheduleItem[]>(initialItems);
  const [logs, setLogs] = useState<HabitLog[]>(initialLogs);

  const workspaceMap = useMemo(
    () => new Map(workspaces.map((w) => [w.id, w])),
    [workspaces]
  );

  const todayItems = useMemo(() => {
    return items
      .filter((item) => {
        if (item.kind === "event" && item.starts_at) {
          return toManilaDateString(item.starts_at) === today;
        }
        return item.due_date === today;
      })
      .sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === "event" ? -1 : 1;
        if (a.starts_at && b.starts_at) {
          return a.starts_at.localeCompare(b.starts_at);
        }
        return a.created_at.localeCompare(b.created_at);
      });
  }, [items, today]);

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

  const upcomingBirthdays = useMemo(() => {
    return initialBirthdays
      .map((b) => ({
        birthday: b,
        ...getNextBirthdayOccurrence(b.birth_date, today),
      }))
      .filter((entry) => entry.daysUntil <= 45)
      .sort((a, b) => a.daysUntil - b.daysUntil);
  }, [initialBirthdays, today]);

  async function toggleItemDone(item: ScheduleItem) {
    const nextDone = !item.done;
    const previous = items;
    setItems((prev) =>
      prev.map((it) => (it.id === item.id ? { ...it, done: nextDone } : it))
    );
    const supabase = createClient();
    const { error } = await supabase
      .from("items")
      .update({ done: nextDone })
      .eq("id", item.id);
    if (error) setItems(previous);
  }

  async function toggleHabitToday(habitId: string) {
    const done = logsByHabit.get(habitId)?.has(today) ?? false;
    const previous = logs;

    if (done) {
      setLogs((prev) =>
        prev.filter((l) => !(l.habit_id === habitId && l.done_on === today))
      );
    } else {
      setLogs((prev) => [
        ...prev,
        { habit_id: habitId, user_id: userId, done_on: today },
      ]);
    }

    const supabase = createClient();
    if (done) {
      const { error } = await supabase
        .from("habit_logs")
        .delete()
        .eq("habit_id", habitId)
        .eq("done_on", today);
      if (error) setLogs(previous);
    } else {
      const { error } = await supabase
        .from("habit_logs")
        .insert({ habit_id: habitId, user_id: userId, done_on: today });
      if (error) setLogs(previous);
    }
  }

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6">
        <h2 className="text-2xl font-semibold tracking-tight">{greeting}</h2>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          {formatReadableDate(today)} · Asia/Manila
        </p>
      </section>

      {/* Today's Schedule + Today's Habits */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Today's Tasks & Events */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarDays
                className="h-4 w-4 text-[var(--text-muted)]"
                strokeWidth={1.7}
              />
              <h3 className="text-sm font-semibold">
                Today&apos;s Tasks &amp; Events
              </h3>
            </div>
            <Link
              href="/schedule"
              className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              Schedule
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {todayItems.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-3">
              Nothing scheduled for today.
            </p>
          ) : (
            <ul className="space-y-2">
              {todayItems.map((item) => {
                const ws = item.workspace_id
                  ? workspaceMap.get(item.workspace_id)
                  : null;
                return (
                  <li
                    key={item.id}
                    className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => void toggleItemDone(item)}
                      aria-label={item.done ? "Mark incomplete" : "Mark complete"}
                      className={`mt-0.5 h-5 w-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer ${
                        item.done
                          ? "bg-[var(--success)] border-[var(--success)] text-white"
                          : "border-[var(--border)] bg-[var(--card)]"
                      }`}
                    >
                      {item.done && (
                        <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-medium truncate ${
                          item.done ? "line-through text-[var(--text-muted)]" : ""
                        }`}
                      >
                        {item.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)] mt-0.5">
                        {item.kind === "event" && item.starts_at ? (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatManilaTime(item.starts_at)}
                          </span>
                        ) : (
                          <span>Task</span>
                        )}
                        {ws && (
                          <span className="inline-flex items-center gap-1">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: ws.color }}
                            />
                            {ws.name}
                          </span>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Today's Habits */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckSquare
                className="h-4 w-4 text-[var(--text-muted)]"
                strokeWidth={1.7}
              />
              <h3 className="text-sm font-semibold">Today&apos;s Habits</h3>
            </div>
            <Link
              href="/habits"
              className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              All habits
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {initialHabits.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-3">
              No active habits yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {initialHabits.map((habit) => {
                const doneSet = logsByHabit.get(habit.id) ?? new Set<string>();
                const doneToday = doneSet.has(today);
                const streaks = computeHabitStreaks(doneSet, today);
                return (
                  <li key={habit.id}>
                    <button
                      type="button"
                      onClick={() => void toggleHabitToday(habit.id)}
                      className="w-full flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-left hover:bg-[var(--card-muted)]/60 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`h-5 w-5 rounded-md border flex items-center justify-center shrink-0 ${
                            doneToday
                              ? "bg-[var(--success)] border-[var(--success)] text-white"
                              : "border-[var(--border)] bg-[var(--card)]"
                          }`}
                        >
                          {doneToday && (
                            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                          )}
                        </span>
                        <span className="text-sm shrink-0">
                          {habit.emoji || "✨"}
                        </span>
                        <span
                          className={`text-sm font-medium truncate ${
                            doneToday ? "text-[var(--text-muted)]" : ""
                          }`}
                        >
                          {habit.name}
                        </span>
                      </span>

                      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] shrink-0">
                        <Flame
                          className={`h-3 w-3 ${
                            streaks.current > 0 ? "text-[#D97742]" : ""
                          }`}
                        />
                        {streaks.current}d
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Upcoming Birthdays */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cake
              className="h-4 w-4 text-[var(--text-muted)]"
              strokeWidth={1.7}
            />
            <h3 className="text-sm font-semibold">Upcoming Birthdays</h3>
          </div>
          <Link
            href="/schedule"
            className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
          >
            Manage
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {upcomingBirthdays.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            No birthdays in the next 45 days.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {upcomingBirthdays.map(
              ({ birthday: b, nextDate, daysUntil, turningAge }) => (
                <div
                  key={b.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5"
                >
                  <p className="text-sm font-medium truncate">
                    🎂 {b.name}
                    {turningAge !== null && turningAge > 0 && (
                      <span className="ml-1.5 text-xs font-normal text-[var(--text-muted)]">
                        ({turningAge})
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {formatReadableDate(nextDate)} ·{" "}
                    {daysUntil === 0
                      ? "Today!"
                      : daysUntil === 1
                        ? "Tomorrow"
                        : `in ${daysUntil} days`}
                  </p>
                </div>
              )
            )}
          </div>
        )}
      </section>

      {/* Your Workspaces */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <FolderKanban
              className="h-4 w-4 text-[var(--text-muted)]"
              strokeWidth={1.7}
            />
            <h3 className="text-sm font-semibold">Your Workspaces</h3>
          </div>
          <Link
            href="/workspaces"
            className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
          >
            Manage
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {workspaces.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            No workspaces yet.{" "}
            <Link href="/workspaces" className="underline text-[var(--text)]">
              Create your first workspace
            </Link>
            .
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {workspaces.map((ws) => (
              <Link
                key={ws.id}
                href={`/workspaces/${ws.id}`}
                className="group flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 hover:bg-[var(--card-muted)] transition-colors"
              >
                <span
                  className="h-8 w-8 rounded-xl border border-black/10 flex items-center justify-center text-base shrink-0"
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
