import { getAuthenticatedContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { HomeDashboard } from "@/components/HomeDashboard";
import { SupabaseSetupCard } from "@/components/SupabaseSetupCard";
import type { Birthday, Habit, HabitLog, ScheduleItem } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const ctx = await getAuthenticatedContext();
  if (ctx.envMissing) {
    return <SupabaseSetupCard />;
  }

  const supabase = await createClient();
  const [
    { data: itemsData },
    { data: habitsData },
    { data: logsData },
    { data: birthdaysData },
  ] = await Promise.all([
    supabase
      .from("items")
      .select(
        "id, user_id, workspace_id, kind, title, notes, due_date, starts_at, ends_at, done, created_at"
      )
      .order("created_at", { ascending: true }),
    supabase
      .from("habits")
      .select("id, user_id, name, emoji, archived, created_at")
      .eq("archived", false)
      .order("created_at", { ascending: true }),
    supabase
      .from("habit_logs")
      .select("habit_id, user_id, done_on")
      .order("done_on", { ascending: false }),
    supabase
      .from("birthdays")
      .select("id, user_id, name, birth_date, notes")
      .order("name", { ascending: true }),
  ]);

  return (
    <AppShell
      title="Home"
      userEmail={ctx.userEmail}
      aal={ctx.aal}
      workspaces={ctx.workspaces}
    >
      <HomeDashboard
        userId={ctx.userId}
        workspaces={ctx.workspaces}
        initialItems={(itemsData as ScheduleItem[] | null) ?? []}
        initialHabits={(habitsData as Habit[] | null) ?? []}
        initialLogs={(logsData as HabitLog[] | null) ?? []}
        initialBirthdays={(birthdaysData as Birthday[] | null) ?? []}
      />
    </AppShell>
  );
}
