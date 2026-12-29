import { Settings } from "lucide-react";
import { getAuthenticatedContext } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { PlaceholderScreen } from "@/components/PlaceholderScreen";
import { SupabaseSetupCard } from "@/components/SupabaseSetupCard";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const ctx = await getAuthenticatedContext();
  if (ctx.envMissing) {
    return <SupabaseSetupCard />;
  }

  return (
    <AppShell
      title="Settings"
      userEmail={ctx.userEmail}
      aal={ctx.aal}
      workspaces={ctx.workspaces}
    >
      <PlaceholderScreen
        title="Settings"
        description="Profile preferences, theme defaults, and security controls will live here."
        stageLabel="Coming soon"
        icon={<Settings className="h-5 w-5" strokeWidth={1.6} />}
      />
    </AppShell>
  );
}
