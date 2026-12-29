import { getAuthenticatedContext } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { HomeDashboard } from "@/components/HomeDashboard";
import { SupabaseSetupCard } from "@/components/SupabaseSetupCard";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const ctx = await getAuthenticatedContext();
  if (ctx.envMissing) {
    return <SupabaseSetupCard />;
  }

  return (
    <AppShell
      title="Home"
      userEmail={ctx.userEmail}
      aal={ctx.aal}
      workspaces={ctx.workspaces}
    >
      <HomeDashboard
        userEmail={ctx.userEmail}
        aal={ctx.aal}
        workspaces={ctx.workspaces}
      />
    </AppShell>
  );
}
