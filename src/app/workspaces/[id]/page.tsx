import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText } from "lucide-react";
import { getAuthenticatedContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { SupabaseSetupCard } from "@/components/SupabaseSetupCard";

export const dynamic = "force-dynamic";

export default async function WorkspaceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await getAuthenticatedContext();
  if (ctx.envMissing) {
    return <SupabaseSetupCard />;
  }

  const { id } = await params;
  const workspace = ctx.workspaces.find((w) => w.id === id);
  if (!workspace) {
    notFound();
  }

  const supabase = await createClient();
  const { count } = await supabase
    .from("pages")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspace.id)
    .is("trashed_at", null);

  return (
    <AppShell
      title={`${workspace.emoji ? `${workspace.emoji} ` : ""}${workspace.name}`}
      userEmail={ctx.userEmail}
      aal={ctx.aal}
      workspaces={ctx.workspaces}
    >
      <div className="space-y-6">
        <Link
          href="/workspaces"
          className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.7} />
          Back to My Workspaces
        </Link>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] overflow-hidden">
          <div
            className="h-3 w-full border-b border-black/5"
            style={{ backgroundColor: workspace.color }}
          />
          <div className="p-6 flex items-center gap-4">
            <span
              className="h-12 w-12 rounded-2xl border border-black/10 flex items-center justify-center text-2xl shrink-0"
              style={{ backgroundColor: workspace.color }}
            >
              {workspace.emoji || "🦢"}
            </span>
            <div>
              <h2 className="text-xl font-semibold tracking-tight">
                {workspace.name}
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {count ?? 0} {(count ?? 0) === 1 ? "page" : "pages"}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-8 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--header)]">
            <FileText className="h-5 w-5" strokeWidth={1.6} />
          </div>
          <h3 className="text-base font-semibold tracking-tight">
            Pages &amp; blocks coming next
          </h3>
          <p className="text-sm text-[var(--text-muted)] mt-1 max-w-md mx-auto">
            This workspace is ready. Rich pages, subpages, and databases will
            live here in the next stage.
          </p>
        </div>
      </div>
    </AppShell>
  );
}
