"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Workspace } from "@/lib/types";

interface DeleteWorkspaceModalProps {
  workspace: Workspace;
  onClose: () => void;
  onDeleted: (workspaceId: string) => void;
}

export function DeleteWorkspaceModal({
  workspace,
  onClose,
  onDeleted,
}: DeleteWorkspaceModalProps) {
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [countError, setCountError] = useState("");
  const [confirmName, setConfirmName] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadPageCount() {
      try {
        const supabase = createClient();
        const { count, error } = await supabase
          .from("pages")
          .select("id", { count: "exact", head: true })
          .eq("workspace_id", workspace.id);

        if (!active) return;
        if (error) {
          setCountError("Could not verify page count.");
        } else {
          setPageCount(count ?? 0);
        }
      } catch {
        if (active) setCountError("Could not verify page count.");
      }
    }

    void loadPageCount();
    return () => {
      active = false;
    };
  }, [workspace.id]);

  const nameMatches = confirmName === workspace.name;

  async function handleConfirmDelete(e: React.FormEvent) {
    e.preventDefault();
    if (!nameMatches || deleting) return;

    setDeleting(true);
    setDeleteError("");

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("workspaces")
        .delete()
        .eq("id", workspace.id);

      if (error) {
        setDeleteError(error.message || "Failed to delete workspace.");
        setDeleting(false);
        return;
      }

      onDeleted(workspace.id);
    } catch {
      setDeleteError("Network error while deleting workspace.");
      setDeleting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/35 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-workspace-title"
        className="relative z-10 w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--danger)]/15 text-[var(--danger)]">
              <AlertTriangle className="h-4 w-4" strokeWidth={1.8} />
            </div>
            <div>
              <h2
                id="delete-workspace-title"
                className="text-base font-semibold tracking-tight"
              >
                Delete workspace
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {workspace.emoji ? `${workspace.emoji} ` : ""}
                {workspace.name}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--card-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.7} />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger)]/10 p-3.5 text-xs space-y-1.5">
          <p className="font-medium text-[var(--danger)]">
            This action is permanent and cannot be undone.
          </p>
          <p className="text-[var(--text)]">
            {pageCount === null && !countError
              ? "Checking pages inside this workspace..."
              : countError
                ? countError
                : `This workspace currently has ${pageCount} ${
                    pageCount === 1 ? "page" : "pages"
                  } (including any subpages or trashed pages), which will all be permanently deleted.`}
          </p>
        </div>

        {deleteError && (
          <div className="mt-3 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger)]/10 px-3 py-2 text-xs text-[var(--danger)]">
            {deleteError}
          </div>
        )}

        <form onSubmit={handleConfirmDelete} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="confirm-workspace-name"
              className="block text-xs text-[var(--text-muted)] mb-1.5"
            >
              Type{" "}
              <span className="font-mono font-semibold text-[var(--text)]">
                {workspace.name}
              </span>{" "}
              to confirm deletion
            </label>
            <input
              id="confirm-workspace-name"
              type="text"
              autoFocus
              value={confirmName}
              onChange={(e) => setConfirmName(e.target.value)}
              placeholder={workspace.name}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm outline-none focus:border-[var(--danger)]"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-2 text-sm hover:bg-[var(--card-muted)] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!nameMatches || deleting}
              className="rounded-xl bg-[var(--danger)] text-white px-4 py-2 text-sm font-medium hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer"
            >
              {deleting ? "Deleting..." : "Delete permanently"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
