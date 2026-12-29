import { getAuthenticatedContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { ScheduleClient } from "@/components/ScheduleClient";
import { SupabaseSetupCard } from "@/components/SupabaseSetupCard";
import type { Birthday, ScheduleItem } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function SchedulePage() {
  const ctx = await getAuthenticatedContext();
  if (ctx.envMissing) {
    return <SupabaseSetupCard />;
  }

  const supabase = await createClient();
  const [{ data: itemsData }, { data: birthdaysData }] = await Promise.all([
    supabase
      .from("items")
      .select(
        "id, user_id, workspace_id, kind, title, notes, due_date, starts_at, ends_at, done, created_at"
      )
      .order("created_at", { ascending: true }),
    supabase
      .from("birthdays")
      .select("id, user_id, name, birth_date, notes")
      .order("name", { ascending: true }),
  ]);

  return (
    <AppShell
      title="Schedule"
      userEmail={ctx.userEmail}
      aal={ctx.aal}
      workspaces={ctx.workspaces}
    >
      <ScheduleClient
        userId={ctx.userId}
        initialItems={(itemsData as ScheduleItem[] | null) ?? []}
        initialBirthdays={(birthdaysData as Birthday[] | null) ?? []}
        workspaces={ctx.workspaces}
      />
    </AppShell>
  );
}
