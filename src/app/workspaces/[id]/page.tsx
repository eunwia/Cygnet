import { notFound } from "next/navigation";
import { getAuthenticatedContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { SupabaseSetupCard } from "@/components/SupabaseSetupCard";
import { WorkspaceClient } from "@/components/WorkspaceClient";
import type { PageRecord } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function WorkspaceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const ctx = await getAuthenticatedContext();
  if (ctx.envMissing) {
    return <SupabaseSetupCard />;
  }

  const [{ id }, { page: initialPageId }] = await Promise.all([
    params,
    searchParams,
  ]);
  const workspace = ctx.workspaces.find((w) => w.id === id);
  if (!workspace) {
    notFound();
  }

  const supabase = await createClient();
  const { data: initialPagesData, error: pagesError } = await supabase
    .from("pages")
    .select(
      "id, user_id, workspace_id, parent_id, kind, title, content, db_schema, position, is_locked, trashed_at, created_at, updated_at"
    )
    .eq("workspace_id", workspace.id)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });

  let pagesData = initialPagesData;

  // Fallback if 002_page_lock.sql migration has not been run yet
  if (pagesError) {
    const fallback = await supabase
      .from("pages")
      .select(
        "id, user_id, workspace_id, parent_id, kind, title, content, db_schema, position, trashed_at, created_at, updated_at"
      )
      .eq("workspace_id", workspace.id)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true });
    pagesData = fallback.data as typeof pagesData;
  }

  return (
    <AppShell
      title={`${workspace.emoji ? `${workspace.emoji} ` : ""}${workspace.name}`}
      userEmail={ctx.userEmail}
      aal={ctx.aal}
      workspaces={ctx.workspaces}
    >
      <WorkspaceClient
        workspace={workspace}
        userId={ctx.userId}
        initialPages={(pagesData as PageRecord[] | null) ?? []}
        initialSelectedId={initialPageId}
      />
    </AppShell>
  );
}
