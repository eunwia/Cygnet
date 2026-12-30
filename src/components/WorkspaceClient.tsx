"use client";

import React, { useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  IndentDecrease,
  Lock,
  LockOpen,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Table2,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { flushPendingSaves, removeDraft } from "@/lib/drafts";
import {
  createEncryptedSession,
  isEncryptedPayload,
  unlockEncryptedPayload,
  type EncryptedPayload,
} from "@/lib/page-crypto";
import {
  buildPageTree,
  partitionPages,
  type PageTreeNode,
} from "@/lib/pages";
import type { DatabaseSchema, PageRecord, Workspace } from "@/lib/types";
import { DatabaseView } from "@/components/DatabaseView";

const PageEditor = dynamic(
  () => import("@/components/PageEditor").then((m) => m.PageEditor),
  {
    ssr: false,
    loading: () => (
      <div className="py-12 text-center text-sm text-[var(--text-muted)]">
        Loading editor...
      </div>
    ),
  }
);

interface WorkspaceClientProps {
  workspace: Workspace;
  userId: string;
  initialPages: PageRecord[];
  initialSelectedId?: string;
}

function isPageLocked(page: PageRecord): boolean {
  return Boolean(page.is_locked) || isEncryptedPayload(page.content);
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

export function WorkspaceClient({
  workspace,
  userId,
  initialPages,
  initialSelectedId,
}: WorkspaceClientProps) {
  const [pages, setPages] = useState<PageRecord[]>(initialPages);
  const { activePages, trashedPages } = useMemo(
    () => partitionPages(pages),
    [pages]
  );
  const tree = useMemo(() => buildPageTree(activePages), [activePages]);

  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (
      initialSelectedId &&
      activePages.some((p) => p.id === initialSelectedId)
    ) {
      return initialSelectedId;
    }
    return tree[0]?.page.id ?? activePages[0]?.id ?? null;
  });
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    () => new Set(activePages.map((p) => p.id))
  );
  const [mobileTreeOpen, setMobileTreeOpen] = useState(false);
  const [showTrash, setShowTrash] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState("");

  // Inline rename in tree
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  // Permanent delete confirmation modal
  const [permanentDeletePage, setPermanentDeletePage] =
    useState<PageRecord | null>(null);
  const [deletingPermanent, setDeletingPermanent] = useState(false);

  // Page lock & encryption state (in-memory only, auto-clears on page switch)
  const [unlockedSession, setUnlockedSession] = useState<{
    pageId: string;
    blocks: unknown[];
    key: CryptoKey;
    salt: string;
  } | null>(null);
  const [unlockPassphrase, setUnlockPassphrase] = useState("");
  const [showUnlockPassphrase, setShowUnlockPassphrase] = useState(false);
  const [unlockError, setUnlockError] = useState("");
  const [unlocking, setUnlocking] = useState(false);

  const [lockModalPage, setLockModalPage] = useState<PageRecord | null>(null);
  const [lockPassphrase, setLockPassphrase] = useState("");
  const [lockConfirm, setLockConfirm] = useState("");
  const [showLockPassphrase, setShowLockPassphrase] = useState(false);
  const [lockError, setLockError] = useState("");
  const [locking, setLocking] = useState(false);

  const [removeLockModalPage, setRemoveLockModalPage] =
    useState<PageRecord | null>(null);
  const [removeLockPassphrase, setRemoveLockPassphrase] = useState("");
  const [showRemoveLockPassphrase, setShowRemoveLockPassphrase] =
    useState(false);
  const [removeLockError, setRemoveLockError] = useState("");
  const [removingLock, setRemovingLock] = useState(false);

  const selectedPage = useMemo(
    () => activePages.find((p) => p.id === selectedId) ?? null,
    [activePages, selectedId]
  );

  const pageById = useMemo(
    () => new Map(activePages.map((p) => [p.id, p])),
    [activePages]
  );

  const getParentPath = useCallback(
    (page: PageRecord): string => {
      const names: string[] = [];
      const seen = new Set<string>([page.id]);
      let currentParentId = page.parent_id;
      while (currentParentId) {
        if (seen.has(currentParentId)) break;
        seen.add(currentParentId);
        const parent = pageById.get(currentParentId);
        if (!parent) break;
        names.unshift(
          parent.title ||
            (parent.kind === "database" ? "Untitled Database" : "Untitled")
        );
        currentParentId = parent.parent_id;
      }
      return names.join(" / ");
    },
    [pageById]
  );

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const filteredPages = useMemo(() => {
    if (!trimmedQuery) return [];
    const titleMatches: PageRecord[] = [];
    const contentMatches: PageRecord[] = [];

    for (const p of activePages) {
      const title = (p.title || "").toLowerCase();
      if (title.includes(trimmedQuery)) {
        titleMatches.push(p);
      } else if (
        !isPageLocked(p) &&
        extractTextFromJson(p.content).toLowerCase().includes(trimmedQuery)
      ) {
        contentMatches.push(p);
      }
    }

    return [...titleMatches, ...contentMatches];
  }, [activePages, trimmedQuery]);

  const selectPageAndReveal = useCallback(
    (page: PageRecord) => {
      setExpandedIds((prev) => {
        const next = new Set(prev);
        let currentParentId = page.parent_id;
        const seen = new Set<string>([page.id]);
        while (currentParentId && !seen.has(currentParentId)) {
          seen.add(currentParentId);
          next.add(currentParentId);
          currentParentId = pageById.get(currentParentId)?.parent_id ?? null;
        }
        return next;
      });
      setSelectedId(page.id);
      setUnlockedSession(null);
      setUnlockPassphrase("");
      setUnlockError("");
      setShowTrash(false);
      setMobileTreeOpen(false);
    },
    [pageById]
  );

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  async function handleCreatePage(
    parentId: string | null = null,
    kind: "page" | "database" = "page"
  ) {
    setError("");
    const siblings = activePages.filter(
      (p) => (p.parent_id ?? null) === parentId
    );
    const maxPos = siblings.reduce((m, p) => Math.max(m, p.position), 0);

    try {
      const supabase = createClient();
      const { data, error: insertError } = await supabase
        .from("pages")
        .insert({
          user_id: userId,
          workspace_id: workspace.id,
          parent_id: parentId,
          kind,
          title: kind === "database" ? "Untitled Database" : "Untitled",
          content: [],
          db_schema: kind === "database" ? {} : {},
          position: maxPos + 1,
        })
        .select(
          "id, user_id, workspace_id, parent_id, kind, title, content, db_schema, position, trashed_at, created_at, updated_at"
        )
        .single();

      if (insertError || !data) {
        setError(insertError?.message || "Could not create page.");
        return;
      }

      const created = data as PageRecord;
      setPages((prev) => [...prev, created]);
      if (parentId) {
        setExpandedIds((prev) => new Set(prev).add(parentId));
      }
      setSelectedId(created.id);
      setShowTrash(false);
      setMobileTreeOpen(false);
    } catch {
      setError("Network error while creating page.");
    }
  }

  async function handleRenameSubmit(pageId: string) {
    const trimmed = renameValue.trim() || "Untitled";
    setRenamingId(null);
    setError("");

    const previous = pages;
    setPages((prev) =>
      prev.map((p) => (p.id === pageId ? { ...p, title: trimmed } : p))
    );

    try {
      const supabase = createClient();
      const { error: updateError } = await supabase
        .from("pages")
        .update({ title: trimmed })
        .eq("id", pageId);

      if (updateError) {
        setPages(previous);
        setError(updateError.message || "Could not rename page.");
      }
    } catch {
      setPages(previous);
      setError("Network error while renaming page.");
    }
  }

  async function handleMoveSibling(
    page: PageRecord,
    siblings: PageTreeNode[],
    index: number,
    direction: -1 | 1
  ) {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= siblings.length) return;

    const reordered = [...siblings];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);

    const posMap = new Map<string, number>();
    reordered.forEach((node, idx) => posMap.set(node.page.id, idx + 1));

    const previous = pages;
    setPages((prev) =>
      prev.map((p) =>
        posMap.has(p.id) ? { ...p, position: posMap.get(p.id)! } : p
      )
    );

    try {
      const supabase = createClient();
      const results = await Promise.all(
        reordered.map((node, idx) =>
          supabase
            .from("pages")
            .update({ position: idx + 1 })
            .eq("id", node.page.id)
        )
      );
      const failed = results.find((r) => r.error);
      if (failed?.error) {
        setPages(previous);
        setError(failed.error.message || "Could not reorder pages.");
      }
    } catch {
      setPages(previous);
      setError("Network error while reordering pages.");
    }
  }

  async function handleNestUnderPrev(
    page: PageRecord,
    siblings: PageTreeNode[],
    index: number
  ) {
    if (index <= 0) return;
    const newParent = siblings[index - 1].page;
    const newSiblings = activePages.filter((p) => p.parent_id === newParent.id);
    const nextPos =
      newSiblings.reduce((m, p) => Math.max(m, p.position), 0) + 1;

    const previous = pages;
    setPages((prev) =>
      prev.map((p) =>
        p.id === page.id
          ? { ...p, parent_id: newParent.id, position: nextPos }
          : p
      )
    );
    setExpandedIds((prev) => new Set(prev).add(newParent.id));

    try {
      const supabase = createClient();
      const { error: updateError } = await supabase
        .from("pages")
        .update({ parent_id: newParent.id, position: nextPos })
        .eq("id", page.id);

      if (updateError) {
        setPages(previous);
        setError(updateError.message || "Could not nest page.");
      }
    } catch {
      setPages(previous);
      setError("Network error while nesting page.");
    }
  }

  async function handleUnnest(page: PageRecord) {
    if (!page.parent_id) return;
    const currentParent = activePages.find((p) => p.id === page.parent_id);
    const newParentId = currentParent?.parent_id ?? null;
    const newSiblings = activePages.filter(
      (p) => (p.parent_id ?? null) === newParentId
    );
    const nextPos =
      newSiblings.reduce((m, p) => Math.max(m, p.position), 0) + 1;

    const previous = pages;
    setPages((prev) =>
      prev.map((p) =>
        p.id === page.id
          ? { ...p, parent_id: newParentId, position: nextPos }
          : p
      )
    );

    try {
      const supabase = createClient();
      const { error: updateError } = await supabase
        .from("pages")
        .update({ parent_id: newParentId, position: nextPos })
        .eq("id", page.id);

      if (updateError) {
        setPages(previous);
        setError(updateError.message || "Could not unnest page.");
      }
    } catch {
      setPages(previous);
      setError("Network error while unnesting page.");
    }
  }

  async function handleTrashPage(page: PageRecord) {
    setError("");
    const now = new Date().toISOString();
    const previous = pages;
    const updated = pages.map((p) =>
      p.id === page.id ? { ...p, trashed_at: now } : p
    );
    setPages(updated);

    if (selectedId === page.id) {
      const nextActive = partitionPages(updated).activePages;
      setSelectedId(nextActive[0]?.id ?? null);
    }

    try {
      const supabase = createClient();
      const { error: trashError } = await supabase
        .from("pages")
        .update({ trashed_at: now })
        .eq("id", page.id);

      if (trashError) {
        setPages(previous);
        setError(trashError.message || "Could not move page to trash.");
      }
    } catch {
      setPages(previous);
      setError("Network error while trashing page.");
    }
  }

  async function handleRestorePage(page: PageRecord) {
    setError("");
    const activeSet = new Set(activePages.map((p) => p.id));
    const needsRootPromote =
      page.parent_id !== null && !activeSet.has(page.parent_id);
    const nextParentId = needsRootPromote ? null : page.parent_id;

    const previous = pages;
    setPages((prev) =>
      prev.map((p) =>
        p.id === page.id
          ? { ...p, trashed_at: null, parent_id: nextParentId }
          : p
      )
    );

    try {
      const supabase = createClient();
      const { error: restoreError } = await supabase
        .from("pages")
        .update({ trashed_at: null, parent_id: nextParentId })
        .eq("id", page.id);

      if (restoreError) {
        setPages(previous);
        setError(restoreError.message || "Could not restore page.");
        return;
      }

      setSelectedId(page.id);
      setShowTrash(false);
    } catch {
      setPages(previous);
      setError("Network error while restoring page.");
    }
  }

  async function handlePermanentDelete() {
    if (!permanentDeletePage || deletingPermanent) return;
    setDeletingPermanent(true);
    setError("");

    const targetId = permanentDeletePage.id;

    try {
      const supabase = createClient();
      const { error: delError } = await supabase
        .from("pages")
        .delete()
        .eq("id", targetId);

      if (delError) {
        setError(delError.message || "Could not permanently delete page.");
        setDeletingPermanent(false);
        return;
      }

      // Cascade delete locally (remove target and any descendants)
      setPages((prev) => {
        const toRemove = new Set<string>([targetId]);
        let added = true;
        while (added) {
          added = false;
          for (const p of prev) {
            if (p.parent_id && toRemove.has(p.parent_id) && !toRemove.has(p.id)) {
              toRemove.add(p.id);
              added = true;
            }
          }
        }
        return prev.filter((p) => !toRemove.has(p.id));
      });
      setPermanentDeletePage(null);
    } catch {
      setError("Network error while deleting page.");
    } finally {
      setDeletingPermanent(false);
    }
  }

  const handlePageSaved = useCallback(
    (
      pageId: string,
      title: string,
      content: unknown[] | EncryptedPayload
    ) => {
      setPages((prev) =>
        prev.map((p) => (p.id === pageId ? { ...p, title, content } : p))
      );
    },
    []
  );

  async function handleLockSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!lockModalPage || locking) return;
    if (lockPassphrase.length < 4) {
      setLockError("Passphrase must be at least 4 characters.");
      return;
    }
    if (lockPassphrase !== lockConfirm) {
      setLockError("Passphrases do not match.");
      return;
    }

    setLocking(true);
    setLockError("");
    try {
      const blocks = Array.isArray(lockModalPage.content)
        ? lockModalPage.content
        : [];
      const { payload } = await createEncryptedSession(blocks, lockPassphrase);

      const supabase = createClient();
      const { error: updateError } = await supabase
        .from("pages")
        .update({ is_locked: true, content: payload })
        .eq("id", lockModalPage.id);

      if (updateError) {
        setLockError(
          updateError.message ||
            "Could not lock page. Make sure the 002_page_lock.sql migration has been run."
        );
        setLocking(false);
        return;
      }

      removeDraft(lockModalPage.id);
      setPages((prev) =>
        prev.map((p) =>
          p.id === lockModalPage.id
            ? { ...p, is_locked: true, content: payload }
            : p
        )
      );
      setUnlockedSession(null);
      setLockModalPage(null);
      setLockPassphrase("");
      setLockConfirm("");
    } catch {
      setLockError("Could not encrypt page in this browser.");
    } finally {
      setLocking(false);
    }
  }

  async function handleUnlockSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPage || unlocking) return;
    if (!unlockPassphrase) {
      setUnlockError("Enter your passphrase.");
      return;
    }

    setUnlocking(true);
    setUnlockError("");
    try {
      if (isEncryptedPayload(selectedPage.content)) {
        const result = await unlockEncryptedPayload(
          selectedPage.content,
          unlockPassphrase
        );
        setUnlockedSession({
          pageId: selectedPage.id,
          blocks: result.blocks,
          key: result.key,
          salt: result.salt,
        });
      } else {
        const blocks = Array.isArray(selectedPage.content)
          ? selectedPage.content
          : [];
        const session = await createEncryptedSession(blocks, unlockPassphrase);
        const supabase = createClient();
        await supabase
          .from("pages")
          .update({ is_locked: true, content: session.payload })
          .eq("id", selectedPage.id);
        setPages((prev) =>
          prev.map((p) =>
            p.id === selectedPage.id
              ? { ...p, is_locked: true, content: session.payload }
              : p
          )
        );
        setUnlockedSession({
          pageId: selectedPage.id,
          blocks,
          key: session.key,
          salt: session.salt,
        });
      }
      setUnlockPassphrase("");
    } catch {
      setUnlockError("Incorrect passphrase.");
    } finally {
      setUnlocking(false);
    }
  }

  async function handleRemoveLockSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!removeLockModalPage || removingLock) return;
    if (!removeLockPassphrase) {
      setRemoveLockError("Enter your passphrase.");
      return;
    }

    setRemovingLock(true);
    setRemoveLockError("");
    try {
      await flushPendingSaves();

      const supabase = createClient();
      const { data: latestRow, error: fetchError } = await supabase
        .from("pages")
        .select("content")
        .eq("id", removeLockModalPage.id)
        .single();

      if (fetchError || !latestRow) {
        setRemoveLockError("Could not load page to verify passphrase.");
        return;
      }

      const latestContent = latestRow.content;
      let plainBlocks: unknown[] = Array.isArray(latestContent)
        ? latestContent
        : [];

      if (isEncryptedPayload(latestContent)) {
        try {
          const result = await unlockEncryptedPayload(
            latestContent,
            removeLockPassphrase
          );
          plainBlocks = result.blocks;
        } catch {
          setRemoveLockError("Incorrect passphrase.");
          return;
        }
      }

      const { error: updateError } = await supabase
        .from("pages")
        .update({ is_locked: false, content: plainBlocks })
        .eq("id", removeLockModalPage.id);

      if (updateError) {
        setRemoveLockError(
          updateError.message || "Could not remove page lock."
        );
        return;
      }

      setPages((prev) =>
        prev.map((p) =>
          p.id === removeLockModalPage.id
            ? { ...p, is_locked: false, content: plainBlocks }
            : p
        )
      );
      setUnlockedSession(null);
      setRemoveLockModalPage(null);
      setRemoveLockPassphrase("");
    } catch {
      setRemoveLockError("Could not verify passphrase or remove lock.");
    } finally {
      setRemovingLock(false);
    }
  }

  const handleDatabaseUpdated = useCallback(
    (pageId: string, title: string, dbSchema: DatabaseSchema) => {
      setPages((prev) =>
        prev.map((p) =>
          p.id === pageId ? { ...p, title, db_schema: dbSchema } : p
        )
      );
    },
    []
  );

  function renderTreeNodes(
    nodes: PageTreeNode[],
    depth: number = 0
  ): React.ReactNode {
    return nodes.map((node, index) => {
      const { page, children } = node;
      const isSelected = selectedId === page.id && !showTrash;
      const isExpanded = expandedIds.has(page.id);
      const isRenaming = renamingId === page.id;

      return (
        <div key={page.id}>
          <div
            style={{ paddingLeft: `${depth * 14 + 6}px` }}
            className={`group flex items-center gap-1 rounded-xl pr-1.5 py-1.5 text-sm transition-colors ${
              isSelected
                ? "bg-[var(--header)] text-[var(--text)] font-medium"
                : "text-[var(--text-muted)] hover:bg-[var(--card-muted)] hover:text-[var(--text)]"
            }`}
          >
            <button
              type="button"
              onClick={() => toggleExpand(page.id)}
              aria-label={isExpanded ? "Collapse subpages" : "Expand subpages"}
              className={`p-0.5 rounded hover:bg-black/5 shrink-0 cursor-pointer ${
                children.length === 0 ? "opacity-0 pointer-events-none" : ""
              }`}
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>

            {isRenaming ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleRenameSubmit(page.id);
                }}
                className="flex-1 min-w-0"
              >
                <input
                  type="text"
                  autoFocus
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onBlur={() => void handleRenameSubmit(page.id)}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 text-xs text-[var(--text)] outline-none"
                />
              </form>
            ) : (
                <button
                type="button"
                onClick={() => {
                  setSelectedId(page.id);
                  setUnlockedSession(null);
                  setUnlockPassphrase("");
                  setUnlockError("");
                  setShowTrash(false);
                  setMobileTreeOpen(false);
                }}
                className="flex-1 min-w-0 flex items-center gap-1.5 text-left truncate cursor-pointer"
              >
                {page.kind === "database" ? (
                  <Table2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
                ) : (
                  <FileText className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
                )}
                <span className="truncate text-xs">{page.title || "Untitled"}</span>
                {isPageLocked(page) && (
                  <Lock
                    className="h-3 w-3 shrink-0 text-[var(--text-muted)]"
                    strokeWidth={1.8}
                  />
                )}
              </button>
            )}

            {/* Quick actions on hover/focus (always visible on selected for phone usability) */}
            {!isRenaming && (
              <div
                className={`flex items-center gap-0.5 shrink-0 ${
                  isSelected
                    ? "opacity-100"
                    : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
                } transition-opacity`}
              >
                <button
                  type="button"
                  onClick={() => void handleCreatePage(page.id)}
                  title="Add subpage"
                  aria-label="Add subpage"
                  className="p-1 rounded hover:bg-black/10 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRenamingId(page.id);
                    setRenameValue(page.title);
                  }}
                  title="Rename"
                  aria-label="Rename page"
                  className="p-1 rounded hover:bg-black/10 cursor-pointer"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                {index > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleMoveSibling(page, nodes, index, -1)
                    }
                    title="Move up"
                    aria-label="Move up"
                    className="p-1 rounded hover:bg-black/10 cursor-pointer"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                )}
                {index < nodes.length - 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleMoveSibling(page, nodes, index, 1)
                    }
                    title="Move down"
                    aria-label="Move down"
                    className="p-1 rounded hover:bg-black/10 cursor-pointer"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                )}
                {index > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleNestUnderPrev(page, nodes, index)
                    }
                    title="Nest under previous page"
                    aria-label="Nest page"
                    className="p-1 rounded hover:bg-black/10 cursor-pointer"
                  >
                    <CornerDownRight className="h-3 w-3" />
                  </button>
                )}
                {page.parent_id && (
                  <button
                    type="button"
                    onClick={() => void handleUnnest(page)}
                    title="Move out a level"
                    aria-label="Unnest page"
                    className="p-1 rounded hover:bg-black/10 cursor-pointer"
                  >
                    <IndentDecrease className="h-3 w-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleTrashPage(page)}
                  title="Move to trash"
                  aria-label="Move to trash"
                  className="p-1 rounded hover:bg-[var(--danger)]/15 hover:text-[var(--danger)] cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>

          {isExpanded && children.length > 0 && (
            <div>{renderTreeNodes(children, depth + 1)}</div>
          )}
        </div>
      );
    });
  }

  const pageTreePanel = (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-2 pb-3 mb-2 border-b border-[var(--border)]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="h-6 w-6 rounded-lg border border-black/10 flex items-center justify-center text-xs shrink-0"
            style={{ backgroundColor: workspace.color }}
          >
            {workspace.emoji || "🦢"}
          </span>
          <span className="font-semibold text-sm truncate">
            {workspace.name}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void handleCreatePage(null, "page")}
            title="New page"
            aria-label="New page"
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] text-[var(--accent-text)] px-2 py-1 text-xs font-medium hover:opacity-90 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Page
          </button>
          <button
            type="button"
            onClick={() => void handleCreatePage(null, "database")}
            title="New database"
            aria-label="New database"
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs font-medium hover:bg-[var(--card-muted)] cursor-pointer"
          >
            <Table2 className="h-3.5 w-3.5" />
            DB
          </button>
        </div>
      </div>

      {/* Search bar */}
      <div className="relative mb-2">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search files..."
          aria-label="Search files in workspace"
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-8 pr-7 py-1.5 text-xs outline-none focus:border-[var(--text-muted)]"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto space-y-0.5 pr-0.5">
        {trimmedQuery ? (
          filteredPages.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-4 text-center">
              No matching files found.
            </p>
          ) : (
            <div className="space-y-0.5">
              {filteredPages.map((page) => {
                const isSelected = page.id === selectedId && !showTrash;
                const parentPath = getParentPath(page);
                return (
                  <button
                    key={page.id}
                    type="button"
                    onClick={() => selectPageAndReveal(page)}
                    className={`w-full flex items-start gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[var(--header)] text-[var(--text)] font-medium"
                        : "text-[var(--text-muted)] hover:bg-[var(--card-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {page.kind === "database" ? (
                      <Table2
                        className="h-3.5 w-3.5 shrink-0 mt-0.5"
                        strokeWidth={1.7}
                      />
                    ) : (
                      <FileText
                        className="h-3.5 w-3.5 shrink-0 mt-0.5"
                        strokeWidth={1.7}
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate flex items-center gap-1.5">
                        <span className="truncate">
                          {page.title ||
                            (page.kind === "database"
                              ? "Untitled Database"
                              : "Untitled")}
                        </span>
                        {isPageLocked(page) && (
                          <Lock
                            className="h-3 w-3 shrink-0 text-[var(--text-muted)]"
                            strokeWidth={1.8}
                          />
                        )}
                      </p>
                      {parentPath && (
                        <p className="text-[10px] text-[var(--text-muted)] truncate">
                          {parentPath}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )
        ) : tree.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-4 text-center">
            No pages yet. Click <strong>New</strong> to create one.
          </p>
        ) : (
          renderTreeNodes(tree)
        )}
      </div>

      <div className="pt-3 mt-3 border-t border-[var(--border)]">
        <button
          type="button"
          onClick={() => {
            setShowTrash((prev) => !prev);
            setMobileTreeOpen(false);
          }}
          className={`w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors cursor-pointer ${
            showTrash
              ? "bg-[var(--header)] text-[var(--text)] font-medium"
              : "text-[var(--text-muted)] hover:bg-[var(--card-muted)] hover:text-[var(--text)]"
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.7} />
            Trash
          </span>
          {trashedPages.length > 0 && (
            <span className="rounded-full bg-[var(--bg)] border border-[var(--border)] px-2 py-0.5 text-[10px]">
              {trashedPages.length}
            </span>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Top breadcrumb + mobile page switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/workspaces"
          className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.7} />
          My Workspaces
        </Link>

        <div className="flex lg:hidden items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileTreeOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--card-muted)] cursor-pointer"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            {mobileTreeOpen ? "Hide pages" : `Pages (${activePages.length})`}
          </button>
          <button
            type="button"
            onClick={() => void handleCreatePage(null)}
            className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] text-[var(--accent-text)] px-3 py-1.5 text-xs font-medium cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            New page
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger)]/10 px-4 py-2.5 text-xs text-[var(--danger)] flex items-center justify-between gap-2"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            className="p-0.5 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Mobile collapsible page tree */}
      {mobileTreeOpen && (
        <div className="lg:hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 max-h-80 overflow-y-auto">
          {pageTreePanel}
        </div>
      )}

      {/* Desktop 2-column workspace + editor */}
      <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-5 items-start">
        <aside className="hidden lg:block rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 min-h-[540px]">
          {pageTreePanel}
        </aside>

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-6 min-h-[540px]">
          {showTrash ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                <div>
                  <h2 className="text-lg font-semibold tracking-tight">
                    Trash
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Restore a page or delete it permanently. Trashed pages also
                    hide their subpages.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTrash(false)}
                  className="rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs hover:bg-[var(--card-muted)] cursor-pointer"
                >
                  Back to pages
                </button>
              </div>

              {trashedPages.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)] py-8 text-center">
                  Trash is empty.
                </p>
              ) : (
                <ul className="space-y-2">
                  {trashedPages.map((tp) => (
                    <li
                      key={tp.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">
                          {tp.title || "Untitled"}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Trashed{" "}
                          {tp.trashed_at
                            ? new Date(tp.trashed_at).toLocaleDateString()
                            : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleRestorePage(tp)}
                          className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs hover:bg-[var(--card-muted)] cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => setPermanentDeletePage(tp)}
                          className="inline-flex items-center gap-1 rounded-xl bg-[var(--danger)]/15 text-[var(--danger)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--danger)]/25 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete forever
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : selectedPage ? (
            selectedPage.kind === "database" ? (
              <DatabaseView
                key={selectedPage.id}
                database={selectedPage}
                userId={userId}
                onDatabaseUpdated={handleDatabaseUpdated}
              />
            ) : isPageLocked(selectedPage) &&
              unlockedSession?.pageId !== selectedPage.id ? (
              <div className="py-14 max-w-sm mx-auto text-center space-y-4">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--header)]">
                  <Lock className="h-5 w-5" strokeWidth={1.7} />
                </div>
                <div className="space-y-1">
                  <h2 className="text-lg font-semibold tracking-tight">
                    {selectedPage.title || "Untitled"}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    This page is encrypted and locked. Enter its passphrase to
                    view or edit.
                  </p>
                </div>

                <form
                  onSubmit={(e) => void handleUnlockSubmit(e)}
                  className="space-y-3 text-left"
                >
                  <div className="relative">
                    <input
                      type={showUnlockPassphrase ? "text" : "password"}
                      value={unlockPassphrase}
                      onChange={(e) => {
                        setUnlockPassphrase(e.target.value);
                        setUnlockError("");
                      }}
                      placeholder="Enter page passphrase"
                      autoFocus
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-3.5 pr-9 py-2 text-sm outline-none focus:border-[var(--text-muted)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowUnlockPassphrase((prev) => !prev)}
                      aria-label={
                        showUnlockPassphrase
                          ? "Hide passphrase"
                          : "Show passphrase"
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      {showUnlockPassphrase ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>

                  {unlockError && (
                    <p className="text-xs text-[var(--danger)]">{unlockError}</p>
                  )}

                  <button
                    type="submit"
                    disabled={unlocking}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] text-[var(--accent-text)] px-4 py-2 text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    <LockOpen className="h-3.5 w-3.5" />
                    {unlocking ? "Decrypting..." : "Unlock page"}
                  </button>
                </form>
              </div>
            ) : (
              <PageEditor
                key={`${selectedPage.id}-${
                  unlockedSession?.pageId === selectedPage.id
                    ? "unlocked"
                    : "plain"
                }`}
                page={selectedPage}
                userId={userId}
                onPageSaved={handlePageSaved}
                decryptedContent={
                  unlockedSession?.pageId === selectedPage.id
                    ? unlockedSession.blocks
                    : undefined
                }
                encryptionSession={
                  unlockedSession?.pageId === selectedPage.id
                    ? { key: unlockedSession.key, salt: unlockedSession.salt }
                    : null
                }
                headerActions={
                  isPageLocked(selectedPage) ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setUnlockedSession(null);
                          setUnlockPassphrase("");
                          setUnlockError("");
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--card-muted)] transition-colors cursor-pointer"
                        title="Lock page now"
                      >
                        <Lock className="h-3 w-3" />
                        Lock
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRemoveLockPassphrase("");
                          setRemoveLockError("");
                          setShowRemoveLockPassphrase(false);
                          setRemoveLockModalPage(selectedPage);
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--card-muted)] transition-colors cursor-pointer"
                        title="Verify passphrase and remove encryption lock from this page"
                      >
                        <LockOpen className="h-3 w-3" />
                        Remove lock
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setLockPassphrase("");
                        setLockConfirm("");
                        setLockError("");
                        setShowLockPassphrase(false);
                        setLockModalPage(selectedPage);
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--card-muted)] transition-colors cursor-pointer"
                      title="Encrypt and lock this page with a passphrase"
                    >
                      <Lock className="h-3 w-3" />
                      Lock page
                    </button>
                  )
                }
              />
            )
          ) : (
            <div className="py-16 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--header)]">
                <FileText className="h-5 w-5" strokeWidth={1.6} />
              </div>
              <h2 className="text-base font-semibold">No page selected</h2>
              <p className="text-sm text-[var(--text-muted)] max-w-sm mx-auto">
                Create a page to start writing with headings, checklists,
                toggles, and private images.
              </p>
              <button
                type="button"
                onClick={() => void handleCreatePage(null)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] text-[var(--accent-text)] px-4 py-2 text-sm font-medium hover:opacity-90 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Create first page
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Remove Lock Verification Modal */}
      {removeLockModalPage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/35 backdrop-blur-[1px]"
            onClick={() => setRemoveLockModalPage(null)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-10 w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--header)] shrink-0">
                <LockOpen className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-semibold truncate">
                  Remove lock from &ldquo;{removeLockModalPage.title || "Untitled"}&rdquo;?
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Verify passphrase to continue
                </p>
              </div>
            </div>

            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Re-enter this page&apos;s passphrase to decrypt it and remove the
              lock. Once removed, its contents will be stored unencrypted.
            </p>

            <form
              onSubmit={(e) => void handleRemoveLockSubmit(e)}
              className="space-y-3"
            >
              <div className="relative">
                <input
                  type={showRemoveLockPassphrase ? "text" : "password"}
                  value={removeLockPassphrase}
                  onChange={(e) => {
                    setRemoveLockPassphrase(e.target.value);
                    setRemoveLockError("");
                  }}
                  placeholder="Enter current passphrase"
                  autoFocus
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-3.5 pr-9 py-2 text-sm outline-none focus:border-[var(--text-muted)]"
                />
                <button
                  type="button"
                  onClick={() =>
                    setShowRemoveLockPassphrase((prev) => !prev)
                  }
                  aria-label={
                    showRemoveLockPassphrase
                      ? "Hide passphrase"
                      : "Show passphrase"
                  }
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  {showRemoveLockPassphrase ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>

              {removeLockError && (
                <p className="text-xs text-[var(--danger)]">
                  {removeLockError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRemoveLockModalPage(null)}
                  className="rounded-xl border border-[var(--border)] px-4 py-2 text-xs hover:bg-[var(--card-muted)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={removingLock}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] text-[var(--accent-text)] px-4 py-2 text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  <LockOpen className="h-3.5 w-3.5" />
                  {removingLock ? "Verifying..." : "Remove lock"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lock Page Modal */}
      {lockModalPage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/35 backdrop-blur-[1px]"
            onClick={() => setLockModalPage(null)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-10 w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--header)] shrink-0">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-semibold truncate">
                  Lock &ldquo;{lockModalPage.title || "Untitled"}&rdquo;
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Client-side AES-256 encryption
                </p>
              </div>
            </div>

            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              This page&apos;s contents will be encrypted in your browser before
              saving. If you forget this passphrase, the contents cannot be
              recovered.
            </p>

            <form
              onSubmit={(e) => void handleLockSubmit(e)}
              className="space-y-3"
            >
              <div className="relative">
                <input
                  type={showLockPassphrase ? "text" : "password"}
                  value={lockPassphrase}
                  onChange={(e) => {
                    setLockPassphrase(e.target.value);
                    setLockError("");
                  }}
                  placeholder="Passphrase (min 4 characters)"
                  autoFocus
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-3.5 pr-9 py-2 text-sm outline-none focus:border-[var(--text-muted)]"
                />
                <button
                  type="button"
                  onClick={() => setShowLockPassphrase((prev) => !prev)}
                  aria-label={
                    showLockPassphrase ? "Hide passphrase" : "Show passphrase"
                  }
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  {showLockPassphrase ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>

              <input
                type={showLockPassphrase ? "text" : "password"}
                value={lockConfirm}
                onChange={(e) => {
                  setLockConfirm(e.target.value);
                  setLockError("");
                }}
                placeholder="Confirm passphrase"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm outline-none focus:border-[var(--text-muted)]"
              />

              {lockError && (
                <p className="text-xs text-[var(--danger)]">{lockError}</p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setLockModalPage(null)}
                  className="rounded-xl border border-[var(--border)] px-4 py-2 text-xs hover:bg-[var(--card-muted)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={locking}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] text-[var(--accent-text)] px-4 py-2 text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {locking ? "Encrypting..." : "Encrypt & Lock"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Permanent Delete Confirmation Modal */}
      {permanentDeletePage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/35 backdrop-blur-[1px]"
            onClick={() => setPermanentDeletePage(null)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-10 w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-xl space-y-4"
          >
            <h3 className="text-base font-semibold">
              Permanently delete &ldquo;{permanentDeletePage.title || "Untitled"}&rdquo;?
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              This cannot be undone. Any subpages inside this page will also be
              permanently deleted.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPermanentDeletePage(null)}
                className="rounded-xl border border-[var(--border)] px-4 py-2 text-xs hover:bg-[var(--card-muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingPermanent}
                onClick={() => void handlePermanentDelete()}
                className="rounded-xl bg-[var(--danger)] text-white px-4 py-2 text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {deletingPermanent ? "Deleting..." : "Delete forever"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
