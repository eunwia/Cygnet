import { getAuthenticatedContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { HabitsClient } from "@/components/HabitsClient";
import { SupabaseSetupCard } from "@/components/SupabaseSetupCard";
import type { Habit, HabitLog } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HabitsPage() {
  const ctx = await getAuthenticatedContext();
  if (ctx.envMissing) {
    return <SupabaseSetupCard />;
  }

  const supabase = await createClient();
  const [{ data: habitsData }, { data: logsData }] = await Promise.all([
    supabase
      .from("habits")
      .select("id, user_id, name, emoji, archived, created_at")
      .order("created_at", { ascending: true }),
    supabase
      .from("habit_logs")
      .select("habit_id, user_id, done_on")
      .order("done_on", { ascending: false }),
  ]);

  return (
    <AppShell
      title="Habits"
      userEmail={ctx.userEmail}
      aal={ctx.aal}
      workspaces={ctx.workspaces}
    >
      <HabitsClient
        userId={ctx.userId}
        initialHabits={(habitsData as Habit[] | null) ?? []}
        initialLogs={(logsData as HabitLog[] | null) ?? []}
      />
    </AppShell>
  );
}
