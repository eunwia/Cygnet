"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { PartialBlock } from "@blocknote/core";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/mantine";
import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import { AlertCircle, Check, Loader2, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { PageRecord } from "@/lib/types";

const STORAGE_PREFIX = "cygnet-img://";

function subscribeToDarkMode(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

interface PageEditorProps {
  page: PageRecord;
  userId: string;
  onPageSaved: (pageId: string, title: string, content: unknown[]) => void;
}

type SaveStatus = "saved" | "saving" | "unsaved" | "error";

function readLocalDraft(
  pageId: string
): { title: string; content: unknown[] } | null {
  try {
    const raw = localStorage.getItem(`cygnet-draft-${pageId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { title?: string; content?: unknown[] };
    if (typeof parsed.title === "string" && Array.isArray(parsed.content)) {
      return { title: parsed.title, content: parsed.content };
    }
    return null;
  } catch {
    return null;
  }
}

export function PageEditor({ page, userId, onPageSaved }: PageEditorProps) {
  const dark = useSyncExternalStore(
    subscribeToDarkMode,
    () => document.documentElement.classList.contains("dark"),
    () => false
  );

  const initialDraft = useMemo(() => readLocalDraft(page.id), [page.id]);

  const [title, setTitle] = useState(initialDraft?.title ?? page.title);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(
    initialDraft ? "unsaved" : "saved"
  );
  const [saveError, setSaveError] = useState("");

  const latestTitleRef = useRef(title);
  const latestContentRef = useRef<unknown[]>(
    initialDraft?.content ?? (Array.isArray(page.content) ? page.content : [])
  );
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const uploadFile = useCallback(
    async (file: File): Promise<string> => {
      const supabase = createClient();
      const rawExt = file.name.split(".").pop() ?? "png";
      const ext = rawExt.replace(/[^a-zA-Z0-9]/g, "") || "png";
      const filePath = `${userId}/${page.id}/${crypto.randomUUID()}.${ext}`;

      const { error } = await supabase.storage
        .from("images")
        .upload(filePath, file, { upsert: false });

      if (error) {
        throw new Error(error.message || "Image upload failed.");
      }

      return `${STORAGE_PREFIX}${filePath}`;
    },
    [page.id, userId]
  );

  const resolveFileUrl = useCallback(async (url: string): Promise<string> => {
    if (!url.startsWith(STORAGE_PREFIX)) {
      return url;
    }
    const storagePath = url.slice(STORAGE_PREFIX.length);
    const supabase = createClient();
    const { data, error } = await supabase.storage
      .from("images")
      .createSignedUrl(storagePath, 3600);

    if (error || !data?.signedUrl) {
      throw new Error(error?.message || "Could not load private image.");
    }
    return data.signedUrl;
  }, []);

  const initialBlocks = useMemo(() => {
    const source = initialDraft?.content ?? page.content;
    if (Array.isArray(source) && source.length > 0) {
      return source as PartialBlock[];
    }
    return undefined;
  }, [initialDraft, page.content]);

  const editor = useCreateBlockNote({
    initialContent: initialBlocks,
    uploadFile,
    resolveFileUrl,
  });

  const persistNow = useCallback(async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const titleToSave = latestTitleRef.current.trim() || "Untitled";
    const contentToSave = latestContentRef.current;

    if (isMountedRef.current) {
      setSaveStatus("saving");
      setSaveError("");
    }

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("pages")
        .update({
          title: titleToSave,
          content: contentToSave,
        })
        .eq("id", page.id);

      if (error) {
        if (isMountedRef.current) {
          setSaveStatus("error");
          setSaveError(error.message || "Save failed.");
        }
        return;
      }

      try {
        localStorage.removeItem(`cygnet-draft-${page.id}`);
      } catch {
        // Ignore storage errors
      }

      if (isMountedRef.current) {
        setSaveStatus("saved");
        onPageSaved(page.id, titleToSave, contentToSave);
      }
    } catch {
      if (isMountedRef.current) {
        setSaveStatus("error");
        setSaveError("Network error while saving.");
      }
    }
  }, [onPageSaved, page.id]);

  const scheduleSave = useCallback(
    (nextTitle: string, nextContent: unknown[]) => {
      latestTitleRef.current = nextTitle;
      latestContentRef.current = nextContent;

      try {
        localStorage.setItem(
          `cygnet-draft-${page.id}`,
          JSON.stringify({ title: nextTitle, content: nextContent })
        );
      } catch {
        // Ignore storage quota errors
      }

      setSaveStatus("unsaved");
      setSaveError("");

      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        void persistNow();
      }, 800);
    },
    [page.id, persistNow]
  );

  // Cmd/Ctrl+S immediate save
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void persistNow();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [persistNow]);

  return (
    <div className="flex flex-col h-full">
      {/* Title + Save Status bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-[var(--border)]">
        <input
          type="text"
          value={title}
          onChange={(e) => {
            const val = e.target.value;
            setTitle(val);
            scheduleSave(val, latestContentRef.current);
          }}
          placeholder="Untitled"
          aria-label="Page title"
          className="flex-1 min-w-[180px] bg-transparent text-2xl sm:text-3xl font-semibold tracking-tight outline-none placeholder:text-[var(--text-muted)]/50"
        />

        <div className="flex items-center gap-2 shrink-0 text-xs">
          {saveStatus === "saving" && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[var(--text-muted)]">
              <Loader2 className="h-3 w-3 animate-spin" />
              Saving...
            </span>
          )}
          {saveStatus === "unsaved" && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[var(--text-muted)]">
              Unsaved changes
            </span>
          )}
          {saveStatus === "saved" && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[var(--success)]">
              <Check className="h-3 w-3" strokeWidth={2} />
              Saved
            </span>
          )}
          {saveStatus === "error" && (
            <div className="flex items-center gap-2">
              <span
                title={saveError}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--danger)]/30 bg-[var(--danger)]/10 px-2.5 py-1 text-[var(--danger)]"
              >
                <AlertCircle className="h-3 w-3" />
                Save failed (text kept)
              </span>
              <button
                type="button"
                onClick={() => void persistNow()}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--card)] px-2.5 py-1 hover:bg-[var(--card-muted)] cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                Retry
              </button>
            </div>
          )}
        </div>
      </div>

      {/* BlockNote Editor */}
      <div className="cygnet-editor flex-1 min-h-[360px]">
        <BlockNoteView
          editor={editor}
          theme={dark ? "dark" : "light"}
          onChange={() => {
            scheduleSave(latestTitleRef.current, editor.document as unknown[]);
          }}
        />
      </div>
    </div>
  );
}
