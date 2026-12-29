import { CalendarDays } from "lucide-react";
import { getAuthenticatedContext } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { PlaceholderScreen } from "@/components/PlaceholderScreen";
import { SupabaseSetupCard } from "@/components/SupabaseSetupCard";

export const dynamic = "force-dynamic";

export default async function SchedulePage() {
  const ctx = await getAuthenticatedContext();
  if (ctx.envMissing) {
    return <SupabaseSetupCard />;
  }

  return (
    <AppShell
      title="Schedule"
      userEmail={ctx.userEmail}
      aal={ctx.aal}
      workspaces={ctx.workspaces}
    >
      <PlaceholderScreen
        title="Schedule"
        description="Tasks, calendar events, and birthdays will appear here once built."
        stageLabel="Coming soon"
        icon={<CalendarDays className="h-5 w-5" strokeWidth={1.6} />}
      />
    </AppShell>
  );
}
