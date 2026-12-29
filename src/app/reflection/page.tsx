import { getAuthenticatedContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { ReflectionClient } from "@/components/ReflectionClient";
import { SupabaseSetupCard } from "@/components/SupabaseSetupCard";
import type { Reflection } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ReflectionPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const ctx = await getAuthenticatedContext();
  if (ctx.envMissing) {
    return <SupabaseSetupCard />;
  }

  const { date } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase
    .from("reflections")
    .select("id, user_id, entry_date, mood, prompt, body, created_at")
    .order("entry_date", { ascending: false });

  return (
    <AppShell
      title="Reflection"
      userEmail={ctx.userEmail}
      aal={ctx.aal}
      workspaces={ctx.workspaces}
    >
      <ReflectionClient
        userId={ctx.userId}
        initialEntries={(data as Reflection[] | null) ?? []}
        initialDate={date}
      />
    </AppShell>
  );
}
