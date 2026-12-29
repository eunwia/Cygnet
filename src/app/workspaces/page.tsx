import { getAuthenticatedContext } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { SupabaseSetupCard } from "@/components/SupabaseSetupCard";
import { WorkspacesManager } from "@/components/WorkspacesManager";

export const dynamic = "force-dynamic";

export default async function WorkspacesPage() {
  const ctx = await getAuthenticatedContext();
  if (ctx.envMissing) {
    return <SupabaseSetupCard />;
  }

  return (
    <AppShell
      title="My Workspaces"
      userEmail={ctx.userEmail}
      aal={ctx.aal}
      workspaces={ctx.workspaces}
    >
      <WorkspacesManager
        initialWorkspaces={ctx.workspaces}
        userId={ctx.userId}
      />
    </AppShell>
  );
}
