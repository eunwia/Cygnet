import { BookHeart } from "lucide-react";
import { getAuthenticatedContext } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { PlaceholderScreen } from "@/components/PlaceholderScreen";
import { SupabaseSetupCard } from "@/components/SupabaseSetupCard";

export const dynamic = "force-dynamic";

export default async function ReflectionPage() {
  const ctx = await getAuthenticatedContext();
  if (ctx.envMissing) {
    return <SupabaseSetupCard />;
  }

  return (
    <AppShell
      title="Reflection"
      userEmail={ctx.userEmail}
      aal={ctx.aal}
      workspaces={ctx.workspaces}
    >
      <PlaceholderScreen
        title="Reflection"
        description="Daily mood check-ins, prompts, and private journal entries will live here."
        stageLabel="Coming soon"
        icon={<BookHeart className="h-5 w-5" strokeWidth={1.6} />}
      />
    </AppShell>
  );
}
