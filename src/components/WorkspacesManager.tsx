"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Check,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  PASTEL_COLORS,
  WORKSPACE_EMOJIS,
  type Workspace,
} from "@/lib/types";
import { DeleteWorkspaceModal } from "@/components/DeleteWorkspaceModal";

interface WorkspacesManagerProps {
  initialWorkspaces: Workspace[];
  userId: string;
}

export function WorkspacesManager({
  initialWorkspaces,
  userId,
}: WorkspacesManagerProps) {
  const router = useRouter();
  const [workspaces, setWorkspaces] = useState<Workspace[]>(initialWorkspaces);
  const [error, setError] = useState("");

  // Create form state
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmoji, setNewEmoji] = useState("✨");
  const [newColor, setNewColor] = useState(PASTEL_COLORS[0].hex);
  const [creating, setCreating] = useState(false);

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmoji, setEditEmoji] = useState("");
  const [editColor, setEditColor] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Drag & drop state
  const [draggedId, setDraggedId] = useState<string | null>(null);

  // Delete modal state
  const [deletingWorkspace, setDeletingWorkspace] = useState<Workspace | null>(
    null
  );

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed || creating) return;

    setCreating(true);
    setError("");

    const maxPosition = workspaces.reduce(
      (max, w) => Math.max(max, w.position),
      0
    );

    try {
      const supabase = createClient();
      const { data, error: insertError } = await supabase
        .from("workspaces")
        .insert({
          user_id: userId,
          name: trimmed,
          emoji: newEmoji.trim() || null,
          color: newColor || "#E9E1D5",
          position: maxPosition + 1,
        })
        .select("id, user_id, name, emoji, color, position, created_at")
        .single();

      if (insertError || !data) {
        setError(insertError?.message || "Failed to create workspace.");
        setCreating(false);
        return;
      }

      setWorkspaces((prev) => [...prev, data as Workspace]);
      setNewName("");
      setNewEmoji("✨");
      setNewColor(PASTEL_COLORS[0].hex);
      setShowCreate(false);
      router.refresh();
    } catch {
      setError("Network error while creating workspace.");
    } finally {
      setCreating(false);
    }
  }

  function startEdit(ws: Workspace) {
    setEditingId(ws.id);
    setEditName(ws.name);
    setEditEmoji(ws.emoji ?? "");
    setEditColor(ws.color);
    setError("");
  }

  async function handleSaveEdit(e: React.FormEvent, id: string) {
    e.preventDefault();
    const trimmed = editName.trim();
    if (!trimmed || savingEdit) return;

    setSavingEdit(true);
    setError("");

    try {
      const supabase = createClient();
      const { data, error: updateError } = await supabase
        .from("workspaces")
        .update({
          name: trimmed,
          emoji: editEmoji.trim() || null,
          color: editColor || "#E9E1D5",
        })
        .eq("id", id)
        .select("id, user_id, name, emoji, color, position, created_at")
        .single();

      if (updateError || !data) {
        setError(updateError?.message || "Failed to update workspace.");
        setSavingEdit(false);
        return;
      }

      setWorkspaces((prev) =>
        prev.map((w) => (w.id === id ? (data as Workspace) : w))
      );
      setEditingId(null);
      router.refresh();
    } catch {
      setError("Network error while updating workspace.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function persistOrder(reordered: Workspace[]) {
    const withPositions = reordered.map((w, idx) => ({
      ...w,
      position: idx + 1,
    }));
    const previous = workspaces;
    setWorkspaces(withPositions);
    setError("");

    try {
      const supabase = createClient();
      const updates = withPositions.map((w) =>
        supabase
          .from("workspaces")
          .update({ position: w.position })
          .eq("id", w.id)
      );
      const results = await Promise.all(updates);
      const failed = results.find((r) => r.error);
      if (failed?.error) {
        setWorkspaces(previous);
        setError(failed.error.message || "Could not save new order.");
        return;
      }
      router.refresh();
    } catch {
      setWorkspaces(previous);
      setError("Network error while reordering workspaces.");
    }
  }

  async function moveWorkspace(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= workspaces.length) return;

    const copy = [...workspaces];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIndex, 0, moved);
    await persistOrder(copy);
  }

  async function handleDrop(targetId: string) {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      return;
    }

    const fromIndex = workspaces.findIndex((w) => w.id === draggedId);
    const toIndex = workspaces.findIndex((w) => w.id === targetId);
    setDraggedId(null);
    if (fromIndex === -1 || toIndex === -1) return;

    const copy = [...workspaces];
    const [moved] = copy.splice(fromIndex, 1);
    copy.splice(toIndex, 0, moved);
    await persistOrder(copy);
  }

  function handleDeleted(workspaceId: string) {
    setWorkspaces((prev) => prev.filter((w) => w.id !== workspaceId));
    setDeletingWorkspace(null);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">
            My Workspaces
          </h2>
          <p className="text-sm text-[var(--text-muted)] mt-0.5">
            Organize your spaces with pastel colors, icons, and custom order.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] text-[var(--accent-text)] px-4 py-2 text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
        >
          <Plus className="h-4 w-4" strokeWidth={1.8} />
          New workspace
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger)]/10 px-4 py-3 text-xs text-[var(--danger)]"
        >
          {error}
        </div>
      )}

      {/* Create Workspace Form */}
      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Add a workspace</h3>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--card-muted)] cursor-pointer"
            >
              <X className="h-4 w-4" strokeWidth={1.7} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-3">
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Emoji
              </label>
              <input
                type="text"
                maxLength={8}
                value={newEmoji}
                onChange={(e) => setNewEmoji(e.target.value)}
                placeholder="🦢"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-center outline-none focus:border-[var(--text-muted)]"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Workspace name
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. reading, travel, studio"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm outline-none focus:border-[var(--text-muted)]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {WORKSPACE_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setNewEmoji(em)}
                className={`rounded-lg px-2 py-1 text-sm border transition-colors cursor-pointer ${
                  newEmoji === em
                    ? "border-[var(--text)] bg-[var(--header)]"
                    : "border-transparent hover:bg-[var(--card-muted)]"
                }`}
              >
                {em}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs text-[var(--text-muted)] mb-1.5">
              Pastel color
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {PASTEL_COLORS.map((swatch) => (
                <button
                  key={swatch.hex}
                  type="button"
                  title={swatch.label}
                  onClick={() => setNewColor(swatch.hex)}
                  className={`h-7 w-7 rounded-full border transition-transform cursor-pointer ${
                    newColor.toLowerCase() === swatch.hex.toLowerCase()
                      ? "scale-110 ring-2 ring-[var(--text)] ring-offset-2 ring-offset-[var(--card)] border-black/20"
                      : "border-black/15 hover:scale-105"
                  }`}
                  style={{ backgroundColor: swatch.hex }}
                />
              ))}
              <input
                type="color"
                value={newColor}
                onChange={(e) => setNewColor(e.target.value)}
                aria-label="Custom pastel color"
                className="h-7 w-9 rounded-lg border border-[var(--border)] bg-transparent cursor-pointer"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm hover:bg-[var(--card-muted)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating || !newName.trim()}
              className="rounded-xl bg-[var(--accent)] text-[var(--accent-text)] px-4 py-2 text-sm font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {creating ? "Creating..." : "Create workspace"}
            </button>
          </div>
        </form>
      )}

      {/* Workspace List */}
      {workspaces.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-8 text-center">
          <p className="text-sm text-[var(--text-muted)]">
            No workspaces yet. Create your first workspace above.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {workspaces.map((ws, index) => {
            const isEditing = editingId === ws.id;

            return (
              <li
                key={ws.id}
                draggable={!isEditing}
                onDragStart={() => setDraggedId(ws.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => void handleDrop(ws.id)}
                onDragEnd={() => setDraggedId(null)}
                className={`rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 transition-opacity ${
                  draggedId === ws.id ? "opacity-50" : ""
                }`}
              >
                {isEditing ? (
                  <form
                    onSubmit={(e) => void handleSaveEdit(e, ws.id)}
                    className="space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-[100px_1fr] gap-2.5">
                      <input
                        type="text"
                        maxLength={8}
                        value={editEmoji}
                        onChange={(e) => setEditEmoji(e.target.value)}
                        placeholder="Emoji"
                        className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm text-center outline-none focus:border-[var(--text-muted)]"
                      />
                      <input
                        type="text"
                        required
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-1.5 text-sm outline-none focus:border-[var(--text-muted)]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {PASTEL_COLORS.map((swatch) => (
                        <button
                          key={swatch.hex}
                          type="button"
                          title={swatch.label}
                          onClick={() => setEditColor(swatch.hex)}
                          className={`h-6 w-6 rounded-full border cursor-pointer ${
                            editColor.toLowerCase() === swatch.hex.toLowerCase()
                              ? "ring-2 ring-[var(--text)] ring-offset-2 ring-offset-[var(--card)] border-black/20"
                              : "border-black/15"
                          }`}
                          style={{ backgroundColor: swatch.hex }}
                        />
                      ))}
                      <input
                        type="color"
                        value={editColor}
                        onChange={(e) => setEditColor(e.target.value)}
                        aria-label="Custom color"
                        className="h-6 w-8 rounded border border-[var(--border)] bg-transparent cursor-pointer"
                      />
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs hover:bg-[var(--card-muted)] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingEdit || !editName.trim()}
                        className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] text-[var(--accent-text)] px-3 py-1.5 text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        {savingEdit ? "Saving..." : "Save"}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="hidden sm:inline-flex text-[var(--text-muted)] cursor-grab active:cursor-grabbing"
                        title="Drag to reorder"
                      >
                        <GripVertical className="h-4 w-4" strokeWidth={1.6} />
                      </span>
                      <span
                        className="h-8 w-8 rounded-xl border border-black/10 flex items-center justify-center text-base shrink-0"
                        style={{ backgroundColor: ws.color }}
                      >
                        {ws.emoji || "🦢"}
                      </span>
                      <Link
                        href={`/workspaces/${ws.id}`}
                        className="font-medium text-sm hover:underline truncate"
                      >
                        {ws.name}
                      </Link>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void moveWorkspace(index, -1)}
                        disabled={index === 0}
                        aria-label={`Move ${ws.name} up`}
                        title="Move up"
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--card-muted)] hover:text-[var(--text)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="h-4 w-4" strokeWidth={1.6} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void moveWorkspace(index, 1)}
                        disabled={index === workspaces.length - 1}
                        aria-label={`Move ${ws.name} down`}
                        title="Move down"
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--card-muted)] hover:text-[var(--text)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="h-4 w-4" strokeWidth={1.6} />
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(ws)}
                        aria-label={`Edit ${ws.name}`}
                        title="Rename or recolor"
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--card-muted)] hover:text-[var(--text)] cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" strokeWidth={1.6} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingWorkspace(ws)}
                        aria-label={`Delete ${ws.name}`}
                        title="Delete workspace"
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger)]/10 hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.6} />
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {deletingWorkspace && (
        <DeleteWorkspaceModal
          workspace={deletingWorkspace}
          onClose={() => setDeletingWorkspace(null)}
          onDeleted={handleDeleted}
        />
      )}
    </div>
  );
}
