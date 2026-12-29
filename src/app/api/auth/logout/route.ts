import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST() {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch {
    // Ignore errors when signing out already-cleared sessions
  }

  return NextResponse.json({ ok: true });
}
