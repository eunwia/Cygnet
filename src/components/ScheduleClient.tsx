"use client";

import React, { useMemo, useState } from "react";
import {
  Cake,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  addDays,
  formatManilaTime,
  formatMonthTitle,
  formatReadableDate,
  getBirthdayInYear,
  getManilaToday,
  getMonthGrid,
  getNextBirthdayOccurrence,
  getWeekDates,
  manilaLocalToIso,
  toManilaDateString,
  toManilaTimeInput,
} from "@/lib/manila-time";
import type { Birthday, ScheduleItem, Workspace } from "@/lib/types";

type ScheduleView = "day" | "week" | "month" | "birthdays";

interface ScheduleClientProps {
  userId: string;
  initialItems: ScheduleItem[];
  initialBirthdays: Birthday[];
  workspaces: Workspace[];
}

export function ScheduleClient({
  userId,
  initialItems,
  initialBirthdays,
  workspaces,
}: ScheduleClientProps) {
  const today = useMemo(() => getManilaToday(), []);
  const [view, setView] = useState<ScheduleView>("day");
  const [anchorDate, setAnchorDate] = useState<string>(today);
  const [items, setItems] = useState<ScheduleItem[]>(initialItems);
  const [birthdays, setBirthdays] = useState<Birthday[]>(initialBirthdays);
  const [error, setError] = useState("");

  // Item modal state
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ScheduleItem | null>(null);
  const [itemKind, setItemKind] = useState<"task" | "event">("task");
  const [itemTitle, setItemTitle] = useState("");
  const [itemNotes, setItemNotes] = useState("");
  const [itemWorkspaceId, setItemWorkspaceId] = useState<string>("");
  const [itemDate, setItemDate] = useState<string>(today);
  const [itemStartTime, setItemStartTime] = useState<string>("09:00");
  const [itemEndTime, setItemEndTime] = useState<string>("10:00");
  const [savingItem, setSavingItem] = useState(false);

  // Birthday modal state
  const [bdayModalOpen, setBdayModalOpen] = useState(false);
  const [editingBday, setEditingBday] = useState<Birthday | null>(null);
  const [bdayName, setBdayName] = useState("");
  const [bdayDate, setBdayDate] = useState("");
  const [bdayNotes, setBdayNotes] = useState("");
  const [savingBday, setSavingBday] = useState(false);

  const workspaceMap = useMemo(
    () => new Map(workspaces.map((w) => [w.id, w])),
    [workspaces]
  );

  function getItemDate(item: ScheduleItem): string | null {
    if (item.kind === "event" && item.starts_at) {
      return toManilaDateString(item.starts_at);
    }
    return item.due_date;
  }

  function getItemsForDate(dateStr: string): ScheduleItem[] {
    return items
      .filter((item) => getItemDate(item) === dateStr)
      .sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === "event" ? -1 : 1;
        if (a.starts_at && b.starts_at) {
          return a.starts_at.localeCompare(b.starts_at);
        }
        return a.created_at.localeCompare(b.created_at);
      });
  }

  function getBirthdaysForDate(dateStr: string): Birthday[] {
    const year = Number(dateStr.slice(0, 4));
    return birthdays.filter((b) => getBirthdayInYear(b.birth_date, year) === dateStr);
  }

  function openNewItemModal(defaultDate = anchorDate) {
    setEditingItem(null);
    setItemKind("task");
    setItemTitle("");
    setItemNotes("");
    setItemWorkspaceId("");
    setItemDate(defaultDate);
    setItemStartTime("09:00");
    setItemEndTime("10:00");
    setError("");
    setItemModalOpen(true);
  }

  function openEditItemModal(item: ScheduleItem) {
    setEditingItem(item);
    setItemKind(item.kind);
    setItemTitle(item.title);
    setItemNotes(item.notes ?? "");
    setItemWorkspaceId(item.workspace_id ?? "");
    if (item.kind === "event" && item.starts_at) {
      setItemDate(toManilaDateString(item.starts_at));
      setItemStartTime(toManilaTimeInput(item.starts_at));
      setItemEndTime(item.ends_at ? toManilaTimeInput(item.ends_at) : "");
    } else {
      setItemDate(item.due_date ?? anchorDate);
      setItemStartTime("09:00");
      setItemEndTime("10:00");
    }
    setError("");
    setItemModalOpen(true);
  }

  async function handleSaveItem(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = itemTitle.trim();
    if (!trimmed || savingItem) return;

    let startsAt: string | null = null;
    let endsAt: string | null = null;
    let dueDate: string | null = null;

    if (itemKind === "task") {
      dueDate = itemDate || null;
    } else {
      const datePart = itemDate || today;
      startsAt = manilaLocalToIso(datePart, itemStartTime || "09:00");
      if (itemEndTime) {
        endsAt = manilaLocalToIso(datePart, itemEndTime);
        if (new Date(endsAt) < new Date(startsAt)) {
          setError("End time must be after start time.");
          return;
        }
      }
      dueDate = datePart;
    }

    setSavingItem(true);
    setError("");

    const payload = {
      kind: itemKind,
      title: trimmed,
      notes: itemNotes.trim() || null,
      workspace_id: itemWorkspaceId || null,
      due_date: dueDate,
      starts_at: startsAt,
      ends_at: endsAt,
    };

    try {
      const supabase = createClient();
      if (editingItem) {
        const { data, error: updateErr } = await supabase
          .from("items")
          .update(payload)
          .eq("id", editingItem.id)
          .select(
            "id, user_id, workspace_id, kind, title, notes, due_date, starts_at, ends_at, done, created_at"
          )
          .single();

        if (updateErr || !data) {
          setError(updateErr?.message || "Could not update item.");
          setSavingItem(false);
          return;
        }
        setItems((prev) =>
          prev.map((it) =>
            it.id === editingItem.id ? (data as ScheduleItem) : it
          )
        );
      } else {
        const { data, error: insertErr } = await supabase
          .from("items")
          .insert({ ...payload, user_id: userId, done: false })
          .select(
            "id, user_id, workspace_id, kind, title, notes, due_date, starts_at, ends_at, done, created_at"
          )
          .single();

        if (insertErr || !data) {
          setError(insertErr?.message || "Could not create item.");
          setSavingItem(false);
          return;
        }
        setItems((prev) => [...prev, data as ScheduleItem]);
      }

      setItemModalOpen(false);
    } catch {
      setError("Network error while saving item.");
    } finally {
      setSavingItem(false);
    }
  }

  async function handleToggleDone(item: ScheduleItem) {
    const nextDone = !item.done;
    const previous = items;
    setItems((prev) =>
      prev.map((it) => (it.id === item.id ? { ...it, done: nextDone } : it))
    );

    try {
      const supabase = createClient();
      const { error: err } = await supabase
        .from("items")
        .update({ done: nextDone })
        .eq("id", item.id);
      if (err) {
        setItems(previous);
        setError(err.message || "Could not update item.");
      }
    } catch {
      setItems(previous);
      setError("Network error while updating item.");
    }
  }

  async function handleDeleteItem(itemId: string) {
    const previous = items;
    setItems((prev) => prev.filter((it) => it.id !== itemId));

    try {
      const supabase = createClient();
      const { error: err } = await supabase
        .from("items")
        .delete()
        .eq("id", itemId);
      if (err) {
        setItems(previous);
        setError(err.message || "Could not delete item.");
      }
    } catch {
      setItems(previous);
      setError("Network error while deleting item.");
    }
  }

  function openNewBirthdayModal() {
    setEditingBday(null);
    setBdayName("");
    setBdayDate(today);
    setBdayNotes("");
    setError("");
    setBdayModalOpen(true);
  }

  function openEditBirthdayModal(b: Birthday) {
    setEditingBday(b);
    setBdayName(b.name);
    setBdayDate(b.birth_date);
    setBdayNotes(b.notes ?? "");
    setError("");
    setBdayModalOpen(true);
  }

  async function handleSaveBirthday(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = bdayName.trim();
    if (!trimmed || !bdayDate || savingBday) return;

    setSavingBday(true);
    setError("");

    const payload = {
      name: trimmed,
      birth_date: bdayDate,
      notes: bdayNotes.trim() || null,
    };

    try {
      const supabase = createClient();
      if (editingBday) {
        const { data, error: err } = await supabase
          .from("birthdays")
          .update(payload)
          .eq("id", editingBday.id)
          .select("id, user_id, name, birth_date, notes")
          .single();

        if (err || !data) {
          setError(err?.message || "Could not update birthday.");
          setSavingBday(false);
          return;
        }
        setBirthdays((prev) =>
          prev.map((b) => (b.id === editingBday.id ? (data as Birthday) : b))
        );
      } else {
        const { data, error: err } = await supabase
          .from("birthdays")
          .insert({ ...payload, user_id: userId })
          .select("id, user_id, name, birth_date, notes")
          .single();

        if (err || !data) {
          setError(err?.message || "Could not add birthday.");
          setSavingBday(false);
          return;
        }
        setBirthdays((prev) => [...prev, data as Birthday]);
      }

      setBdayModalOpen(false);
    } catch {
      setError("Network error while saving birthday.");
    } finally {
      setSavingBday(false);
    }
  }

  async function handleDeleteBirthday(id: string) {
    const previous = birthdays;
    setBirthdays((prev) => prev.filter((b) => b.id !== id));

    try {
      const supabase = createClient();
      const { error: err } = await supabase
        .from("birthdays")
        .delete()
        .eq("id", id);
      if (err) {
        setBirthdays(previous);
        setError(err.message || "Could not delete birthday.");
      }
    } catch {
      setBirthdays(previous);
      setError("Network error while deleting birthday.");
    }
  }

  function shiftPeriod(direction: -1 | 1) {
    if (view === "day") {
      setAnchorDate((d) => addDays(d, direction));
    } else if (view === "week") {
      setAnchorDate((d) => addDays(d, direction * 7));
    } else if (view === "month") {
      const [y, m] = anchorDate.split("-").map(Number);
      const dt = new Date(Date.UTC(y, m - 1 + direction, 1));
      setAnchorDate(dt.toISOString().slice(0, 10));
    }
  }

  const [anchorYear, anchorMonth] = anchorDate.split("-").map(Number);
  const weekDates = useMemo(() => getWeekDates(anchorDate), [anchorDate]);
  const monthGrid = useMemo(
    () => getMonthGrid(anchorYear, anchorMonth),
    [anchorYear, anchorMonth]
  );

  const sortedBirthdays = useMemo(() => {
    return [...birthdays]
      .map((b) => ({
        birthday: b,
        ...getNextBirthdayOccurrence(b.birth_date, today),
      }))
      .sort((a, b) => a.daysUntil - b.daysUntil);
  }, [birthdays, today]);

  const unscheduledTasks = useMemo(
    () => items.filter((it) => it.kind === "task" && !it.due_date),
    [items]
  );

  function renderItemCard(item: ScheduleItem) {
    const ws = item.workspace_id ? workspaceMap.get(item.workspace_id) : null;
    return (
      <div
        key={item.id}
        className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3"
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => void handleToggleDone(item)}
            aria-label={item.done ? "Mark incomplete" : "Mark complete"}
            className={`mt-0.5 h-5 w-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              item.done
                ? "bg-[var(--success)] border-[var(--success)] text-white"
                : "border-[var(--border)] bg-[var(--card)] hover:border-[var(--text-muted)]"
            }`}
          >
            {item.done && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
          </button>

          <div className="min-w-0 space-y-1">
            <p
              className={`text-sm font-medium break-words ${
                item.done ? "line-through text-[var(--text-muted)]" : ""
              }`}
            >
              {item.title}
            </p>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--card)] px-2 py-0.5">
                {item.kind === "event" && item.starts_at ? (
                  <>
                    <Clock className="h-3 w-3" />
                    {formatManilaTime(item.starts_at)}
                    {item.ends_at ? ` – ${formatManilaTime(item.ends_at)}` : ""}
                  </>
                ) : (
                  "Task"
                )}
              </span>

              {ws && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--card)] px-2 py-0.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: ws.color }}
                  />
                  {ws.emoji ? `${ws.emoji} ` : ""}
                  {ws.name}
                </span>
              )}
            </div>

            {item.notes && (
              <p className="text-xs text-[var(--text-muted)] break-words">
                {item.notes}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => openEditItemModal(item)}
            aria-label="Edit item"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--card-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void handleDeleteItem(item.id)}
            aria-label="Delete item"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger)]/10 hover:text-[var(--danger)] cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--card)] p-1">
          {(["day", "week", "month", "birthdays"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                view === v
                  ? "bg-[var(--header)] text-[var(--text)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              {v}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openNewBirthdayModal}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-xs font-medium hover:bg-[var(--card-muted)] cursor-pointer"
          >
            <Cake className="h-3.5 w-3.5" />
            Add birthday
          </button>
          <button
            type="button"
            onClick={() => openNewItemModal(anchorDate)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] text-[var(--accent-text)] px-3.5 py-2 text-xs font-medium hover:opacity-90 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add task / event
          </button>
        </div>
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

      {/* Date Navigation Bar */}
      {view !== "birthdays" && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] px-4 py-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => shiftPeriod(-1)}
              aria-label="Previous"
              className="rounded-lg border border-[var(--border)] p-1.5 hover:bg-[var(--card-muted)] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setAnchorDate(today)}
              className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--card-muted)] cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => shiftPeriod(1)}
              aria-label="Next"
              className="rounded-lg border border-[var(--border)] p-1.5 hover:bg-[var(--card-muted)] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <p className="text-sm font-semibold tracking-tight text-right">
            {view === "day" && (
              <>
                {formatReadableDate(anchorDate)}
                {anchorDate === today && (
                  <span className="ml-2 rounded-full bg-[var(--header)] px-2 py-0.5 text-[11px] font-normal">
                    Today (Manila)
                  </span>
                )}
              </>
            )}
            {view === "week" &&
              `${formatReadableDate(weekDates[0])} – ${formatReadableDate(
                weekDates[6]
              )}`}
            {view === "month" && formatMonthTitle(anchorYear, anchorMonth)}
          </p>
        </div>
      )}

      {/* DAY VIEW */}
      {view === "day" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-3">
            {getBirthdaysForDate(anchorDate).map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[#FDF794]/35 dark:bg-[#FDF794]/10 px-3.5 py-2.5 text-sm"
              >
                <span className="inline-flex items-center gap-2 font-medium">
                  <Cake className="h-4 w-4 shrink-0" />
                  {b.name}&apos;s birthday
                </span>
                <button
                  type="button"
                  onClick={() => openEditBirthdayModal(b)}
                  className="text-xs text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Edit
                </button>
              </div>
            ))}

            {getItemsForDate(anchorDate).length === 0 &&
            getBirthdaysForDate(anchorDate).length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <CalendarDays className="h-6 w-6 mx-auto text-[var(--text-muted)]" />
                <p className="text-sm text-[var(--text-muted)]">
                  Nothing scheduled for {formatReadableDate(anchorDate)}.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {getItemsForDate(anchorDate).map(renderItemCard)}
              </div>
            )}
          </div>

          {unscheduledTasks.length > 0 && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Unscheduled tasks
              </h3>
              <div className="space-y-2">
                {unscheduledTasks.map(renderItemCard)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* WEEK VIEW */}
      {view === "week" && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-2.5">
          {weekDates.map((d) => {
            const dayItems = getItemsForDate(d);
            const dayBdays = getBirthdaysForDate(d);
            const isToday = d === today;

            return (
              <div
                key={d}
                className={`rounded-2xl border bg-[var(--card)] p-3 flex flex-col gap-2 min-h-[150px] ${
                  isToday
                    ? "border-[var(--text)] ring-1 ring-[var(--text)]/20"
                    : "border-[var(--border)]"
                }`}
              >
                <div className="flex items-center justify-between gap-1 pb-1.5 border-b border-[var(--border)]">
                  <button
                    type="button"
                    onClick={() => {
                      setAnchorDate(d);
                      setView("day");
                    }}
                    className="text-xs font-semibold hover:underline text-left cursor-pointer"
                  >
                    {formatReadableDate(d)}
                  </button>
                  <button
                    type="button"
                    onClick={() => openNewItemModal(d)}
                    aria-label={`Add item on ${d}`}
                    className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--card-muted)] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="space-y-1.5">
                  {dayBdays.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-lg bg-[#FDF794]/40 dark:bg-[#FDF794]/15 px-2 py-1 text-[11px] font-medium truncate"
                    >
                      🎂 {b.name}
                    </div>
                  ))}
                  {dayItems.map((item) => {
                    const ws = item.workspace_id
                      ? workspaceMap.get(item.workspace_id)
                      : null;
                    return (
                      <div
                        key={item.id}
                        className="flex items-start gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 text-[11px]"
                      >
                        <button
                          type="button"
                          onClick={() => void handleToggleDone(item)}
                          className={`mt-0.5 h-3.5 w-3.5 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                            item.done
                              ? "bg-[var(--success)] border-[var(--success)] text-white"
                              : "border-[var(--border)]"
                          }`}
                        >
                          {item.done && <Check className="h-2.5 w-2.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditItemModal(item)}
                          className={`text-left min-w-0 flex-1 truncate cursor-pointer ${
                            item.done
                              ? "line-through text-[var(--text-muted)]"
                              : ""
                          }`}
                        >
                          {ws && (
                            <span
                              className="inline-block h-1.5 w-1.5 rounded-full mr-1 align-middle"
                              style={{ backgroundColor: ws.color }}
                            />
                          )}
                          {item.kind === "event" && item.starts_at
                            ? `${formatManilaTime(item.starts_at)} `
                            : ""}
                          {item.title}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MONTH VIEW */}
      {view === "month" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3 sm:p-4">
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-[var(--text-muted)] pb-2">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((wd) => (
                <div key={wd}>{wd}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {monthGrid.map(({ date, inMonth }) => {
                const dayItems = getItemsForDate(date);
                const dayBdays = getBirthdaysForDate(date);
                const isToday = date === today;
                const isSelected = date === anchorDate;
                const dayNum = Number(date.slice(8, 10));

                return (
                  <button
                    key={date}
                    type="button"
                    onClick={() => setAnchorDate(date)}
                    className={`min-h-[58px] sm:min-h-[82px] rounded-xl border p-1.5 text-left flex flex-col gap-1 transition-colors cursor-pointer ${
                      isSelected
                        ? "border-[var(--text)] bg-[var(--header)]/60"
                        : isToday
                          ? "border-[var(--text-muted)] bg-[var(--bg)]"
                          : "border-[var(--border)] bg-[var(--bg)]/60 hover:bg-[var(--card-muted)]"
                    } ${!inMonth ? "opacity-40" : ""}`}
                  >
                    <span
                      className={`text-[11px] font-medium self-end px-1 rounded ${
                        isToday ? "bg-[var(--accent)] text-[var(--accent-text)]" : ""
                      }`}
                    >
                      {dayNum}
                    </span>

                    <div className="space-y-0.5 w-full overflow-hidden">
                      {dayBdays.map((b) => (
                        <div
                          key={b.id}
                          className="truncate rounded bg-[#FDF794]/50 dark:bg-[#FDF794]/20 px-1 text-[10px]"
                        >
                          🎂 {b.name}
                        </div>
                      ))}
                      {dayItems.slice(0, 2).map((it) => (
                        <div
                          key={it.id}
                          className={`truncate rounded bg-[var(--card)] border border-[var(--border)] px-1 text-[10px] ${
                            it.done ? "line-through text-[var(--text-muted)]" : ""
                          }`}
                        >
                          {it.title}
                        </div>
                      ))}
                      {dayItems.length > 2 && (
                        <div className="text-[10px] text-[var(--text-muted)] px-1">
                          +{dayItems.length - 2} more
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected day details below month grid (great on phone!) */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                {formatReadableDate(anchorDate)}
              </h3>
              <button
                type="button"
                onClick={() => openNewItemModal(anchorDate)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs hover:bg-[var(--card-muted)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
            {getItemsForDate(anchorDate).length === 0 &&
            getBirthdaysForDate(anchorDate).length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No tasks, events, or birthdays on this day.
              </p>
            ) : (
              <div className="space-y-2">
                {getBirthdaysForDate(anchorDate).map((b) => (
                  <div
                    key={b.id}
                    className="rounded-xl border border-[var(--border)] bg-[#FDF794]/35 dark:bg-[#FDF794]/10 px-3 py-2 text-xs font-medium"
                  >
                    🎂 {b.name}&apos;s birthday
                  </div>
                ))}
                {getItemsForDate(anchorDate).map(renderItemCard)}
              </div>
            )}
          </div>
        </div>
      )}

      {/* BIRTHDAYS VIEW */}
      {view === "birthdays" && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold">Birthdays</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Repeats automatically every year (Asia/Manila).
              </p>
            </div>
            <button
              type="button"
              onClick={openNewBirthdayModal}
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] text-[var(--accent-text)] px-3 py-1.5 text-xs font-medium cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add birthday
            </button>
          </div>

          {sortedBirthdays.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-6 text-center">
              No birthdays saved yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {sortedBirthdays.map(
                ({ birthday: b, nextDate, daysUntil, turningAge }) => (
                  <li
                    key={b.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        🎂 {b.name}
                        {turningAge !== null && turningAge > 0 && (
                          <span className="ml-2 text-xs font-normal text-[var(--text-muted)]">
                            turning {turningAge}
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
                      {b.notes && (
                        <p className="text-xs text-[var(--text-muted)] mt-0.5">
                          {b.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditBirthdayModal(b)}
                        aria-label="Edit birthday"
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--card-muted)] hover:text-[var(--text)] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteBirthday(b.id)}
                        aria-label="Delete birthday"
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger)]/10 hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                )
              )}
            </ul>
          )}
        </div>
      )}

      {/* ADD/EDIT ITEM MODAL */}
      {itemModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/35 backdrop-blur-[1px]"
            onClick={() => setItemModalOpen(false)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleSaveItem}
            className="relative z-10 w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">
                {editingItem ? "Edit item" : "New task or event"}
              </h3>
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="p-1 text-[var(--text-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(["task", "event"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setItemKind(k)}
                  className={`rounded-xl border py-2 text-xs font-medium capitalize cursor-pointer ${
                    itemKind === k
                      ? "border-[var(--text)] bg-[var(--header)]"
                      : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)]"
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Title
              </label>
              <input
                type="text"
                required
                autoFocus
                value={itemTitle}
                onChange={(e) => setItemTitle(e.target.value)}
                placeholder={
                  itemKind === "task" ? "e.g. Pay internet bill" : "e.g. Dentist"
                }
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm outline-none focus:border-[var(--text-muted)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">
                  {itemKind === "task" ? "Due date" : "Date"}
                </label>
                <input
                  type="date"
                  value={itemDate}
                  onChange={(e) => setItemDate(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">
                  Workspace (optional)
                </label>
                <select
                  value={itemWorkspaceId}
                  onChange={(e) => setItemWorkspaceId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none"
                >
                  <option value="">None</option>
                  {workspaces.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.emoji ? `${ws.emoji} ` : ""}
                      {ws.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {itemKind === "event" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">
                    Start time (Manila)
                  </label>
                  <input
                    type="time"
                    value={itemStartTime}
                    onChange={(e) => setItemStartTime(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">
                    End time (optional)
                  </label>
                  <input
                    type="time"
                    value={itemEndTime}
                    onChange={(e) => setItemEndTime(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Notes (optional)
              </label>
              <textarea
                rows={2}
                value={itemNotes}
                onChange={(e) => setItemNotes(e.target.value)}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm outline-none resize-none"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="rounded-xl border border-[var(--border)] px-4 py-2 text-xs hover:bg-[var(--card-muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingItem || !itemTitle.trim()}
                className="rounded-xl bg-[var(--accent)] text-[var(--accent-text)] px-4 py-2 text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {savingItem ? "Saving..." : "Save"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ADD/EDIT BIRTHDAY MODAL */}
      {bdayModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/35 backdrop-blur-[1px]"
            onClick={() => setBdayModalOpen(false)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleSaveBirthday}
            className="relative z-10 w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">
                {editingBday ? "Edit birthday" : "Add birthday"}
              </h3>
              <button
                type="button"
                onClick={() => setBdayModalOpen(false)}
                className="p-1 text-[var(--text-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Name
              </label>
              <input
                type="text"
                required
                autoFocus
                value={bdayName}
                onChange={(e) => setBdayName(e.target.value)}
                placeholder="e.g. Mom"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Birth date
              </label>
              <input
                type="date"
                required
                value={bdayDate}
                onChange={(e) => setBdayDate(e.target.value)}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Gift ideas / notes (optional)
              </label>
              <input
                type="text"
                value={bdayNotes}
                onChange={(e) => setBdayNotes(e.target.value)}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm outline-none"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBdayModalOpen(false)}
                className="rounded-xl border border-[var(--border)] px-4 py-2 text-xs hover:bg-[var(--card-muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingBday || !bdayName.trim() || !bdayDate}
                className="rounded-xl bg-[var(--accent)] text-[var(--accent-text)] px-4 py-2 text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {savingBday ? "Saving..." : "Save"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
