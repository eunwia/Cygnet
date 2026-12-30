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
import {
  readDraft,
  registerPendingSaveHandler,
  removeDraft,
  saveDraft,
} from "@/lib/drafts";
import {
  encryptWithKey,
  type EncryptedPayload,
} from "@/lib/page-crypto";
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
  onPageSaved: (
    pageId: string,
    title: string,
    content: unknown[] | EncryptedPayload
  ) => void;
  decryptedContent?: unknown[];
  encryptionSession?: { key: CryptoKey; salt: string } | null;
  headerActions?: React.ReactNode;
}

type SaveStatus = "saved" | "saving" | "unsaved" | "error";

export function PageEditor({
  page,
  userId,
  onPageSaved,
  decryptedContent,
  encryptionSession,
  headerActions,
}: PageEditorProps) {
  const dark = useSyncExternalStore(
    subscribeToDarkMode,
    () => document.documentElement.classList.contains("dark"),
    () => false
  );

  const isEncrypted = Boolean(encryptionSession);
  const initialDraft = useMemo(
    () => (isEncrypted ? null : readDraft(page.id)),
    [isEncrypted, page.id]
  );

  const [title, setTitle] = useState(initialDraft?.title ?? page.title);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(
    initialDraft ? "unsaved" : "saved"
  );
  const [saveError, setSaveError] = useState("");

  const latestTitleRef = useRef(title);
  const latestContentRef = useRef<unknown[]>(
    isEncrypted
      ? (decryptedContent ?? [])
      : (initialDraft?.content ??
          (Array.isArray(page.content) ? page.content : []))
  );
  const dirtyRef = useRef(Boolean(initialDraft));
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
    const source = isEncrypted
      ? decryptedContent
      : (initialDraft?.content ?? page.content);
    if (Array.isArray(source) && source.length > 0) {
      return source as PartialBlock[];
    }
    return undefined;
  }, [decryptedContent, initialDraft, isEncrypted, page.content]);

  const editor = useCreateBlockNote({
    initialContent: initialBlocks,
    uploadFile,
    resolveFileUrl,
  });

  const persistNow = useCallback(async (): Promise<boolean> => {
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
      const payloadToSave: unknown[] | EncryptedPayload = encryptionSession
        ? await encryptWithKey(
            contentToSave,
            encryptionSession.key,
            encryptionSession.salt
          )
        : contentToSave;

      const supabase = createClient();
      const { error } = await supabase
        .from("pages")
        .update({
          title: titleToSave,
          content: payloadToSave,
        })
        .eq("id", page.id);

      if (error) {
        if (isMountedRef.current) {
          setSaveStatus("error");
          setSaveError(error.message || "Save failed.");
        }
        return false;
      }

      dirtyRef.current = false;
      if (!encryptionSession) {
        removeDraft(page.id);
      }

      if (isMountedRef.current) {
        setSaveStatus("saved");
        onPageSaved(page.id, titleToSave, payloadToSave);
      }
      return true;
    } catch {
      if (isMountedRef.current) {
        setSaveStatus("error");
        setSaveError("Network error while saving.");
      }
      return false;
    }
  }, [encryptionSession, onPageSaved, page.id]);

  // Register flush handler so logout / inactivity logout can save before clearing drafts
  useEffect(() => {
    return registerPendingSaveHandler(async () => {
      if (!dirtyRef.current) return true;
      return await persistNow();
    });
  }, [persistNow]);

  const scheduleSave = useCallback(
    (nextTitle: string, nextContent: unknown[]) => {
      latestTitleRef.current = nextTitle;
      latestContentRef.current = nextContent;
      dirtyRef.current = true;

      if (!isEncrypted) {
        saveDraft(page.id, nextTitle, nextContent);
      }

      setSaveStatus("unsaved");
      setSaveError("");

      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        void persistNow();
      }, 800);
    },
    [isEncrypted, page.id, persistNow]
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
          {headerActions}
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
