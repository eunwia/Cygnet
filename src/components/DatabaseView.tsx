"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Kanban,
  Loader2,
  Plus,
  RotateCcw,
  Table2,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  DRAFT_PREFIX,
  registerPendingSaveHandler,
} from "@/lib/drafts";
import {
  formatMonthTitle,
  getManilaToday,
  getMonthGrid,
} from "@/lib/manila-time";
import type {
  DatabaseRow,
  DatabaseSchema,
  DbColumn,
  DbColumnType,
  DbViewType,
  PageRecord,
} from "@/lib/types";

const DEFAULT_COLUMNS: DbColumn[] = [
  { id: "col_name", name: "Name", type: "text" },
  {
    id: "col_status",
    name: "Status",
    type: "select",
    options: ["To Do", "In Progress", "Done"],
  },
  { id: "col_date", name: "Date", type: "date" },
];

function rowDraftKey(rowId: string): string {
  return `${DRAFT_PREFIX}row-${rowId}`;
}

interface DatabaseViewProps {
  database: PageRecord;
  userId: string;
  onDatabaseUpdated: (
    pageId: string,
    title: string,
    dbSchema: DatabaseSchema
  ) => void;
}

export function DatabaseView({
  database,
  userId,
  onDatabaseUpdated,
}: DatabaseViewProps) {
  const today = useMemo(() => getManilaToday(), []);
  const [title, setTitle] = useState(database.title);
  const [schema, setSchema] = useState<DatabaseSchema>(() => {
    const s = database.db_schema ?? {};
    return {
      columns: s.columns && s.columns.length > 0 ? s.columns : DEFAULT_COLUMNS,
      activeView: s.activeView ?? "table",
      groupByColumnId: s.groupByColumnId,
      dateColumnId: s.dateColumnId,
    };
  });

  const [rows, setRows] = useState<DatabaseRow[]>([]);
  const [loadingRows, setLoadingRows] = useState(true);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState("");
  const [showRowTrash, setShowRowTrash] = useState(false);

  // Add column modal
  const [showAddCol, setShowAddCol] = useState(false);
  const [colName, setColName] = useState("");
  const [colType, setColType] = useState<DbColumnType>("text");
  const [colOptions, setColOptions] = useState("Option 1, Option 2");

  // Calendar month state
  const [calMonth, setCalMonth] = useState(() => ({
    year: Number(today.slice(0, 4)),
    month: Number(today.slice(5, 7)),
  }));

  // Pending row timers
  const pendingRowTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );
  const dirtyRowsRef = useRef<Map<string, DatabaseRow["properties"]>>(new Map());

  const columns = useMemo(
    () => schema.columns ?? DEFAULT_COLUMNS,
    [schema.columns]
  );
  const activeView: DbViewType = schema.activeView ?? "table";
  const selectColumns = useMemo(
    () => columns.filter((c) => c.type === "select"),
    [columns]
  );
  const dateColumns = useMemo(
    () => columns.filter((c) => c.type === "date"),
    [columns]
  );

  const activeGroupCol = useMemo(() => {
    return (
      selectColumns.find((c) => c.id === schema.groupByColumnId) ??
      selectColumns[0] ??
      null
    );
  }, [schema.groupByColumnId, selectColumns]);

  const activeDateCol = useMemo(() => {
    return (
      dateColumns.find((c) => c.id === schema.dateColumnId) ??
      dateColumns[0] ??
      null
    );
  }, [dateColumns, schema.dateColumnId]);

  useEffect(() => {
    let active = true;
    async function loadRows() {
      const supabase = createClient();
      const { data, error: loadErr } = await supabase
        .from("database_rows")
        .select(
          "id, user_id, database_id, properties, position, trashed_at, created_at, updated_at"
        )
        .eq("database_id", database.id)
        .order("position", { ascending: true })
        .order("created_at", { ascending: true });

      if (!active) return;
      if (loadErr) {
        setError(loadErr.message || "Could not load database rows.");
      } else {
        const loaded = (data as DatabaseRow[] | null) ?? [];
        // Rehydrate any unsaved local row drafts
        const hydrated = loaded.map((r) => {
          try {
            const raw = localStorage.getItem(rowDraftKey(r.id));
            if (raw) {
              const parsed = JSON.parse(raw) as DatabaseRow["properties"];
              dirtyRowsRef.current.set(r.id, parsed);
              return { ...r, properties: parsed };
            }
          } catch {
            // Ignore
          }
          return r;
        });
        setRows(hydrated);
      }
      setLoadingRows(false);
    }

    void loadRows();
    const timers = pendingRowTimers.current;
    return () => {
      active = false;
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, [database.id]);

  const flushDirtyRows = useCallback(async (): Promise<boolean> => {
    if (dirtyRowsRef.current.size === 0) return true;
    const supabase = createClient();
    const entries = Array.from(dirtyRowsRef.current.entries());
    const results = await Promise.all(
      entries.map(async ([rowId, props]) => {
        const { error: err } = await supabase
          .from("database_rows")
          .update({ properties: props })
          .eq("id", rowId);
        if (!err) {
          dirtyRowsRef.current.delete(rowId);
          try {
            localStorage.removeItem(rowDraftKey(rowId));
          } catch {
            // Ignore
          }
          return true;
        }
        return false;
      })
    );
    return results.every(Boolean);
  }, []);

  useEffect(() => {
    return registerPendingSaveHandler(flushDirtyRows);
  }, [flushDirtyRows]);

  const activeRows = useMemo(
    () => rows.filter((r) => r.trashed_at === null),
    [rows]
  );
  const trashedRows = useMemo(
    () => rows.filter((r) => r.trashed_at !== null),
    [rows]
  );

  async function saveSchema(nextTitle: string, nextSchema: DatabaseSchema) {
    setSaveState("saving");
    setError("");
    try {
      const supabase = createClient();
      const { error: err } = await supabase
        .from("pages")
        .update({
          title: nextTitle.trim() || "Untitled",
          db_schema: nextSchema,
        })
        .eq("id", database.id);

      if (err) {
        setSaveState("error");
        setError(err.message || "Could not save database settings.");
        return;
      }
      setSaveState("saved");
      onDatabaseUpdated(database.id, nextTitle.trim() || "Untitled", nextSchema);
    } catch {
      setSaveState("error");
      setError("Network error while saving database.");
    }
  }

  function updateRowProperty(
    rowId: string,
    colId: string,
    value: string | number | boolean | null
  ) {
    let nextProps: DatabaseRow["properties"] = {};
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
        nextProps = { ...r.properties, [colId]: value };
        return { ...r, properties: nextProps };
      })
    );

    dirtyRowsRef.current.set(rowId, nextProps);
    try {
      localStorage.setItem(rowDraftKey(rowId), JSON.stringify(nextProps));
    } catch {
      // Ignore
    }

    setSaveState("saving");
    const existingTimer = pendingRowTimers.current.get(rowId);
    if (existingTimer) clearTimeout(existingTimer);

    const timer = setTimeout(async () => {
      pendingRowTimers.current.delete(rowId);
      const propsToSave = dirtyRowsRef.current.get(rowId);
      if (!propsToSave) return;

      const supabase = createClient();
      const { error: err } = await supabase
        .from("database_rows")
        .update({ properties: propsToSave })
        .eq("id", rowId);

      if (err) {
        setSaveState("error");
        setError(err.message || "Could not save row.");
      } else {
        dirtyRowsRef.current.delete(rowId);
        try {
          localStorage.removeItem(rowDraftKey(rowId));
        } catch {
          // Ignore
        }
        setSaveState("saved");
      }
    }, 600);

    pendingRowTimers.current.set(rowId, timer);
  }

  async function handleAddRow(
    initialProps: DatabaseRow["properties"] = {}
  ) {
    setError("");
    const maxPos = activeRows.reduce((m, r) => Math.max(m, r.position), 0);
    const supabase = createClient();
    const { data, error: err } = await supabase
      .from("database_rows")
      .insert({
        user_id: userId,
        database_id: database.id,
        properties: initialProps,
        position: maxPos + 1,
      })
      .select(
        "id, user_id, database_id, properties, position, trashed_at, created_at, updated_at"
      )
      .single();

    if (err || !data) {
      setError(err?.message || "Could not add row.");
      return;
    }
    setRows((prev) => [...prev, data as DatabaseRow]);
  }

  async function handleTrashRow(rowId: string) {
    const now = new Date().toISOString();
    setRows((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, trashed_at: now } : r))
    );
    const supabase = createClient();
    await supabase
      .from("database_rows")
      .update({ trashed_at: now })
      .eq("id", rowId);
  }

  async function handleRestoreRow(rowId: string) {
    setRows((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, trashed_at: null } : r))
    );
    const supabase = createClient();
    await supabase
      .from("database_rows")
      .update({ trashed_at: null })
      .eq("id", rowId);
  }

  async function handlePermanentDeleteRow(rowId: string) {
    setRows((prev) => prev.filter((r) => r.id !== rowId));
    try {
      localStorage.removeItem(rowDraftKey(rowId));
    } catch {
      // Ignore
    }
    const supabase = createClient();
    await supabase.from("database_rows").delete().eq("id", rowId);
  }

  async function handleAddColumn(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = colName.trim();
    if (!trimmed) return;

    const newCol: DbColumn = {
      id: `col_${crypto.randomUUID().slice(0, 8)}`,
      name: trimmed,
      type: colType,
      ...(colType === "select"
        ? {
            options: colOptions
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          }
        : {}),
    };

    const nextSchema: DatabaseSchema = {
      ...schema,
      columns: [...columns, newCol],
    };
    setSchema(nextSchema);
    setColName("");
    setShowAddCol(false);
    await saveSchema(title, nextSchema);
  }

  async function handleDeleteColumn(colId: string) {
    if (columns.length <= 1) return;
    const nextSchema: DatabaseSchema = {
      ...schema,
      columns: columns.filter((c) => c.id !== colId),
    };
    setSchema(nextSchema);
    await saveSchema(title, nextSchema);
  }

  const titleCol = columns[0];
  const monthGrid = useMemo(
    () => getMonthGrid(calMonth.year, calMonth.month),
    [calMonth.year, calMonth.month]
  );

  function getRowLabel(row: DatabaseRow): string {
    const val = titleCol ? row.properties[titleCol.id] : "";
    return typeof val === "string" && val.trim() ? val : "Untitled";
  }

  return (
    <div className="space-y-4">
      {/* Header: Title + Save Status */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => void saveSchema(title, schema)}
          placeholder="Untitled Database"
          className="flex-1 min-w-[180px] bg-transparent text-2xl font-semibold tracking-tight outline-none"
        />

        <div className="flex items-center gap-2 text-xs">
          {saveState === "saving" && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-2.5 py-1 text-[var(--text-muted)]">
              <Loader2 className="h-3 w-3 animate-spin" />
              Saving...
            </span>
          )}
          {saveState === "saved" && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-2.5 py-1 text-[var(--success)]">
              <Check className="h-3 w-3" />
              Saved
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger)]/10 px-3.5 py-2 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      {/* Toolbar: Views + Add Column + Row Trash + New Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--bg)] p-1">
          {(
            [
              { id: "table", label: "Table", icon: Table2 },
              { id: "board", label: "Board", icon: Kanban },
              { id: "calendar", label: "Calendar", icon: Calendar },
            ] as const
          ).map((v) => {
            const Icon = v.icon;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  const nextSchema = { ...schema, activeView: v.id };
                  setSchema(nextSchema);
                  setShowRowTrash(false);
                  void saveSchema(title, nextSchema);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  activeView === v.id && !showRowTrash
                    ? "bg-[var(--header)] text-[var(--text)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {v.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddCol((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs hover:bg-[var(--card-muted)] cursor-pointer"
          >
            <Columns3 className="h-3.5 w-3.5" />
            Add column
          </button>
          <button
            type="button"
            onClick={() => setShowRowTrash((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs cursor-pointer ${
              showRowTrash
                ? "border-[var(--text)] bg-[var(--header)]"
                : "border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--card-muted)]"
            }`}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Row trash ({trashedRows.length})
          </button>
          <button
            type="button"
            onClick={() => void handleAddRow()}
            className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] text-[var(--accent-text)] px-3 py-1.5 text-xs font-medium cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            New row
          </button>
        </div>
      </div>

      {/* Add Column Form */}
      {showAddCol && (
        <form
          onSubmit={handleAddColumn}
          className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              autoFocus
              value={colName}
              onChange={(e) => setColName(e.target.value)}
              placeholder="Column name"
              className="rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs outline-none"
            />
            <select
              value={colType}
              onChange={(e) => setColType(e.target.value as DbColumnType)}
              className="rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs outline-none"
            >
              <option value="text">Text</option>
              <option value="number">Number</option>
              <option value="select">Select</option>
              <option value="date">Date</option>
              <option value="checkbox">Checkbox</option>
            </select>
          </div>

          {colType === "select" && (
            <input
              type="text"
              value={colOptions}
              onChange={(e) => setColOptions(e.target.value)}
              placeholder="Comma-separated options (e.g. Low, Medium, High)"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs outline-none"
            />
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddCol(false)}
              className="rounded-lg border border-[var(--border)] px-3 py-1 text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent)] text-[var(--accent-text)] px-3 py-1 text-xs font-medium cursor-pointer"
            >
              Add column
            </button>
          </div>
        </form>
      )}

      {loadingRows ? (
        <p className="text-xs text-[var(--text-muted)] py-8 text-center">
          Loading rows...
        </p>
      ) : showRowTrash ? (
        /* ROW TRASH */
        <div className="space-y-2">
          {trashedRows.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-8 text-center">
              Row trash is empty.
            </p>
          ) : (
            trashedRows.map((row) => (
              <div
                key={row.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-xs"
              >
                <span className="font-medium truncate">{getRowLabel(row)}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleRestoreRow(row.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 hover:bg-[var(--card-muted)] cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restore
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePermanentDeleteRow(row.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--danger)]/15 text-[var(--danger)] px-2.5 py-1 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : activeView === "table" ? (
        /* TABLE VIEW */
        <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-[var(--bg)] border-b border-[var(--border)]">
                {columns.map((col) => (
                  <th
                    key={col.id}
                    className="px-3 py-2 text-left font-medium text-[var(--text-muted)] min-w-[140px]"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate">{col.name}</span>
                      {columns.length > 1 && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteColumn(col.id)}
                          title="Delete column"
                          className="opacity-40 hover:opacity-100 hover:text-[var(--danger)] cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </th>
                ))}
                <th className="w-10 px-2 py-2" />
              </tr>
            </thead>
            <tbody>
              {activeRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length + 1}
                    className="px-4 py-8 text-center text-[var(--text-muted)]"
                  >
                    No rows yet. Click <strong>New row</strong> to add one.
                  </td>
                </tr>
              ) : (
                activeRows.map((row) => (
                  <tr
                    key={row.id}
                    className="border-t border-[var(--border)] hover:bg-[var(--bg)]/50"
                  >
                    {columns.map((col) => {
                      const val = row.properties[col.id];
                      return (
                        <td key={col.id} className="px-2 py-1.5">
                          {col.type === "checkbox" ? (
                            <input
                              type="checkbox"
                              checked={Boolean(val)}
                              onChange={(e) =>
                                updateRowProperty(
                                  row.id,
                                  col.id,
                                  e.target.checked
                                )
                              }
                              className="h-4 w-4 accent-[var(--accent)] cursor-pointer"
                            />
                          ) : col.type === "select" ? (
                            <select
                              value={typeof val === "string" ? val : ""}
                              onChange={(e) =>
                                updateRowProperty(
                                  row.id,
                                  col.id,
                                  e.target.value || null
                                )
                              }
                              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1 outline-none"
                            >
                              <option value="">—</option>
                              {(col.options ?? []).map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : col.type === "date" ? (
                            <input
                              type="date"
                              value={typeof val === "string" ? val : ""}
                              onChange={(e) =>
                                updateRowProperty(
                                  row.id,
                                  col.id,
                                  e.target.value || null
                                )
                              }
                              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1 outline-none"
                            />
                          ) : (
                            <input
                              type={col.type === "number" ? "number" : "text"}
                              value={
                                val === null || val === undefined
                                  ? ""
                                  : String(val)
                              }
                              onChange={(e) =>
                                updateRowProperty(
                                  row.id,
                                  col.id,
                                  col.type === "number"
                                    ? e.target.value === ""
                                      ? null
                                      : Number(e.target.value)
                                    : e.target.value
                                )
                              }
                              placeholder="..."
                              className="w-full rounded-lg bg-transparent px-2 py-1 outline-none focus:bg-[var(--bg)]"
                            />
                          )}
                        </td>
                      );
                    })}
                    <td className="px-2 py-1.5 text-right">
                      <button
                        type="button"
                        onClick={() => void handleTrashRow(row.id)}
                        title="Move row to trash"
                        className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : activeView === "board" ? (
        /* BOARD VIEW */
        !activeGroupCol ? (
          <p className="text-xs text-[var(--text-muted)] py-8 text-center">
            Add a <strong>Select</strong> column to use Board view.
          </p>
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-2">
            {[...(activeGroupCol.options ?? []), ""].map((groupVal) => {
              const groupRows = activeRows.filter((r) => {
                const v = r.properties[activeGroupCol.id];
                if (!groupVal) return !v;
                return v === groupVal;
              });
              return (
                <div
                  key={groupVal || "__none"}
                  className="w-64 shrink-0 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">
                      {groupVal || "Uncategorized"} ({groupRows.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleAddRow(
                          groupVal ? { [activeGroupCol.id]: groupVal } : {}
                        )
                      }
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--card-muted)] cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    {groupRows.map((row) => (
                      <div
                        key={row.id}
                        className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 space-y-2 text-xs"
                      >
                        <input
                          type="text"
                          value={
                            titleCol && typeof row.properties[titleCol.id] === "string"
                              ? String(row.properties[titleCol.id])
                              : ""
                          }
                          onChange={(e) => {
                            if (titleCol) {
                              updateRowProperty(row.id, titleCol.id, e.target.value);
                            }
                          }}
                          placeholder="Untitled"
                          className="w-full font-medium bg-transparent outline-none"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <select
                            value={
                              typeof row.properties[activeGroupCol.id] === "string"
                                ? String(row.properties[activeGroupCol.id])
                                : ""
                            }
                            onChange={(e) =>
                              updateRowProperty(
                                row.id,
                                activeGroupCol.id,
                                e.target.value || null
                              )
                            }
                            className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 text-[11px] outline-none"
                          >
                            <option value="">Uncategorized</option>
                            {(activeGroupCol.options ?? []).map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => void handleTrashRow(row.id)}
                            className="text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : /* CALENDAR VIEW */
      !activeDateCol ? (
        <p className="text-xs text-[var(--text-muted)] py-8 text-center">
          Add a <strong>Date</strong> column to use Calendar view.
        </p>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() =>
                setCalMonth((p) => {
                  const dt = new Date(Date.UTC(p.year, p.month - 2, 1));
                  return {
                    year: dt.getUTCFullYear(),
                    month: dt.getUTCMonth() + 1,
                  };
                })
              }
              className="rounded-lg border border-[var(--border)] p-1 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-xs font-semibold">
              {formatMonthTitle(calMonth.year, calMonth.month)}
            </span>
            <button
              type="button"
              onClick={() =>
                setCalMonth((p) => {
                  const dt = new Date(Date.UTC(p.year, p.month, 1));
                  return {
                    year: dt.getUTCFullYear(),
                    month: dt.getUTCMonth() + 1,
                  };
                })
              }
              className="rounded-lg border border-[var(--border)] p-1 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {monthGrid.map(({ date, inMonth }) => {
              const dayRows = activeRows.filter(
                (r) => r.properties[activeDateCol.id] === date
              );
              return (
                <div
                  key={date}
                  className={`min-h-[70px] rounded-xl border border-[var(--border)] bg-[var(--bg)] p-1.5 flex flex-col gap-1 ${
                    !inMonth ? "opacity-40" : ""
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-[var(--text-muted)]">
                      {Number(date.slice(8, 10))}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleAddRow({ [activeDateCol.id]: date })
                      }
                      className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                  {dayRows.map((r) => (
                    <div
                      key={r.id}
                      className="truncate rounded bg-[var(--card)] border border-[var(--border)] px-1 py-0.5 text-[10px]"
                    >
                      {getRowLabel(r)}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
