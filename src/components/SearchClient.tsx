"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  BookHeart,
  CalendarDays,
  FileText,
  Search,
  Table2,
} from "lucide-react";
import { partitionPages } from "@/lib/pages";
import { isEncryptedPayload } from "@/lib/page-crypto";
import { formatReadableDate } from "@/lib/manila-time";
import type {
  DatabaseRow,
  PageRecord,
  Reflection,
  ScheduleItem,
  Workspace,
} from "@/lib/types";

interface SearchClientProps {
  workspaces: Workspace[];
  pages: PageRecord[];
  rows: DatabaseRow[];
  items: ScheduleItem[];
  reflections: Reflection[];
}

function extractTextFromJson(val: unknown): string {
  if (typeof val === "string") return val;
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  if (Array.isArray(val)) return val.map(extractTextFromJson).join(" ");
  if (val && typeof val === "object") {
    return Object.values(val as Record<string, unknown>)
      .map(extractTextFromJson)
      .join(" ");
  }
  return "";
}

export function SearchClient({
  workspaces,
  pages,
  rows,
  items,
  reflections,
}: SearchClientProps) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  const workspaceMap = useMemo(
    () => new Map(workspaces.map((w) => [w.id, w])),
    [workspaces]
  );

  const activePages = useMemo(
    () => partitionPages(pages).activePages,
    [pages]
  );
  const activePageMap = useMemo(
    () => new Map(activePages.map((p) => [p.id, p])),
    [activePages]
  );

  const activeRows = useMemo(
    () =>
      rows.filter(
        (r) => r.trashed_at === null && activePageMap.has(r.database_id)
      ),
    [activePageMap, rows]
  );

  const results = useMemo(() => {
    if (!q) {
      return {
        pages: [] as { page: PageRecord; snippet: string }[],
        rows: [] as { row: DatabaseRow; db: PageRecord; text: string }[],
        items: [] as ScheduleItem[],
        reflections: [] as Reflection[],
      };
    }

    const matchedPages = activePages
      .map((page) => {
        const locked = Boolean(page.is_locked) || isEncryptedPayload(page.content);
        if (locked) {
          if (!page.title.toLowerCase().includes(q)) return null;
          return {
            page,
            snippet: "🔒 Locked page",
          };
        }
        const bodyText = extractTextFromJson(page.content);
        const hay = `${page.title} ${bodyText}`.toLowerCase();
        if (!hay.includes(q)) return null;
        return {
          page,
          snippet: bodyText.trim().slice(0, 140),
        };
      })
      .filter((x): x is { page: PageRecord; snippet: string } => x !== null);

    const matchedRows = activeRows
      .map((row) => {
        const db = activePageMap.get(row.database_id);
        if (!db) return null;
        const text = extractTextFromJson(row.properties).trim();
        if (!text.toLowerCase().includes(q)) return null;
        return { row, db, text: text.slice(0, 140) };
      })
      .filter(
        (x): x is { row: DatabaseRow; db: PageRecord; text: string } =>
          x !== null
      );

    const matchedItems = items.filter((it) =>
      `${it.title} ${it.notes ?? ""}`.toLowerCase().includes(q)
    );

    const matchedReflections = reflections.filter((r) =>
      `${r.entry_date} ${r.mood ?? ""} ${r.prompt ?? ""} ${r.body}`
        .toLowerCase()
        .includes(q)
    );

    return {
      pages: matchedPages,
      rows: matchedRows,
      items: matchedItems,
      reflections: matchedReflections,
    };
  }, [activePageMap, activePages, activeRows, items, q, reflections]);

  const totalCount =
    results.pages.length +
    results.rows.length +
    results.items.length +
    results.reflections.length;

  return (
    <div className="space-y-5">
      <div className="relative">
        <Search
          className="h-4 w-4 text-[var(--text-muted)] absolute left-4 top-1/2 -translate-y-1/2"
          strokeWidth={1.7}
        />
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search pages, database rows, tasks, events, and reflections..."
          className="w-full rounded-2xl border border-[var(--border)] bg-[var(--card)] pl-11 pr-4 py-3 text-sm outline-none focus:border-[var(--text-muted)]"
        />
      </div>

      {!q ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-8 text-center text-sm text-[var(--text-muted)]">
          Type a keyword to search across your non-trashed pages, database rows,
          schedule, and reflections.
        </div>
      ) : totalCount === 0 ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-8 text-center text-sm text-[var(--text-muted)]">
          No matches found for &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="space-y-4">
          {results.pages.length > 0 && (
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Pages &amp; Databases ({results.pages.length})
              </h3>
              <ul className="space-y-1.5">
                {results.pages.map(({ page, snippet }) => {
                  const ws = workspaceMap.get(page.workspace_id);
                  return (
                    <li key={page.id}>
                      <Link
                        href={`/workspaces/${page.workspace_id}?page=${page.id}`}
                        className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 hover:bg-[var(--card-muted)] transition-colors"
                      >
                        {page.kind === "database" ? (
                          <Table2 className="h-4 w-4 mt-0.5 shrink-0 text-[var(--text-muted)]" />
                        ) : (
                          <FileText className="h-4 w-4 mt-0.5 shrink-0 text-[var(--text-muted)]" />
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">
                            {page.title || "Untitled"}
                            {ws && (
                              <span className="ml-2 text-xs font-normal text-[var(--text-muted)]">
                                in {ws.emoji ? `${ws.emoji} ` : ""}
                                {ws.name}
                              </span>
                            )}
                          </p>
                          {snippet && (
                            <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                              {snippet}
                            </p>
                          )}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {results.rows.length > 0 && (
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Database Rows ({results.rows.length})
              </h3>
              <ul className="space-y-1.5">
                {results.rows.map(({ row, db, text }) => (
                  <li key={row.id}>
                    <Link
                      href={`/workspaces/${db.workspace_id}?page=${db.id}`}
                      className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 hover:bg-[var(--card-muted)] transition-colors"
                    >
                      <Table2 className="h-4 w-4 mt-0.5 shrink-0 text-[var(--text-muted)]" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{text}</p>
                        <p className="text-xs text-[var(--text-muted)]">
                          in {db.title || "Untitled Database"}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {results.items.length > 0 && (
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Tasks &amp; Events ({results.items.length})
              </h3>
              <ul className="space-y-1.5">
                {results.items.map((item) => (
                  <li key={item.id}>
                    <Link
                      href="/schedule"
                      className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 hover:bg-[var(--card-muted)] transition-colors"
                    >
                      <CalendarDays className="h-4 w-4 mt-0.5 shrink-0 text-[var(--text-muted)]" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-[var(--text-muted)] capitalize">
                          {item.kind}
                          {item.due_date ? ` · ${item.due_date}` : ""}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {results.reflections.length > 0 && (
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Reflections ({results.reflections.length})
              </h3>
              <ul className="space-y-1.5">
                {results.reflections.map((entry) => (
                  <li key={entry.id}>
                    <Link
                      href={`/reflection?date=${entry.entry_date}`}
                      className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 hover:bg-[var(--card-muted)] transition-colors"
                    >
                      <BookHeart className="h-4 w-4 mt-0.5 shrink-0 text-[var(--text-muted)]" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium">
                          {formatReadableDate(entry.entry_date)}
                          {entry.mood ? ` · ${entry.mood}` : ""}
                        </p>
                        {entry.body && (
                          <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                            {entry.body}
                          </p>
                        )}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
