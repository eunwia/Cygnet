import { CheckSquare } from "lucide-react";
import { getAuthenticatedContext } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { PlaceholderScreen } from "@/components/PlaceholderScreen";
import { SupabaseSetupCard } from "@/components/SupabaseSetupCard";

export const dynamic = "force-dynamic";

export default async function HabitsPage() {
  const ctx = await getAuthenticatedContext();
  if (ctx.envMissing) {
    return <SupabaseSetupCard />;
  }

  return (
    <AppShell
      title="Habits"
      userEmail={ctx.userEmail}
      aal={ctx.aal}
      workspaces={ctx.workspaces}
    >
      <PlaceholderScreen
        title="Habits"
        description="Daily habit tracking and gentle streaks will live here."
        stageLabel="Coming soon"
        icon={<CheckSquare className="h-5 w-5" strokeWidth={1.6} />}
      />
    </AppShell>
  );
}
