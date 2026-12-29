import { getAuthenticatedContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { SettingsClient } from "@/components/SettingsClient";
import { SupabaseSetupCard } from "@/components/SupabaseSetupCard";
import type { UserProfile } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const ctx = await getAuthenticatedContext();
  if (ctx.envMissing) {
    return <SupabaseSetupCard />;
  }

  const supabase = await createClient();
  const { data: profileData } = await supabase
    .from("profiles")
    .select("user_id, display_name, theme")
    .eq("user_id", ctx.userId)
    .maybeSingle();

  return (
    <AppShell
      title="Settings"
      userEmail={ctx.userEmail}
      aal={ctx.aal}
      workspaces={ctx.workspaces}
    >
      <SettingsClient
        userId={ctx.userId}
        userEmail={ctx.userEmail}
        initialProfile={(profileData as UserProfile | null) ?? null}
      />
    </AppShell>
  );
}
