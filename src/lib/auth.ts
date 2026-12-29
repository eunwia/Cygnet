import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Workspace } from "@/lib/types";

export interface AuthenticatedContext {
  envMissing: false;
  userEmail: string;
  userId: string;
  aal: string;
  workspaces: Workspace[];
}

export interface EnvMissingContext {
  envMissing: true;
}

export async function getAuthenticatedContext(): Promise<
  AuthenticatedContext | EnvMissingContext
> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return { envMissing: true };
  }

  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    { data: aalData },
    { data: workspacesData },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase
      .from("workspaces")
      .select("id, user_id, name, emoji, color, position, created_at")
      .order("position", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  if (!user) {
    redirect("/login");
  }

  const currentLevel = aalData?.currentLevel ?? "aal1";

  if (currentLevel !== "aal2") {
    const { data: factorsData } = await supabase.auth.mfa.listFactors();
    const hasVerifiedTotp = Boolean(
      factorsData?.totp?.some((f) => f.status === "verified")
    );
    redirect(hasVerifiedTotp ? "/mfa-verify" : "/mfa-setup");
  }

  return {
    envMissing: false,
    userEmail: user.email ?? "Unknown",
    userId: user.id,
    aal: currentLevel,
    workspaces: (workspacesData as Workspace[] | null) ?? [],
  };
}
