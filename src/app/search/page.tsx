import { getAuthenticatedContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { SearchClient } from "@/components/SearchClient";
import { SupabaseSetupCard } from "@/components/SupabaseSetupCard";
import type {
  DatabaseRow,
  PageRecord,
  Reflection,
  ScheduleItem,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function SearchPage() {
  const ctx = await getAuthenticatedContext();
  if (ctx.envMissing) {
    return <SupabaseSetupCard />;
  }

  const supabase = await createClient();
  const [
    { data: pagesData },
    { data: rowsData },
    { data: itemsData },
    { data: reflectionsData },
  ] = await Promise.all([
    supabase
      .from("pages")
      .select(
        "id, user_id, workspace_id, parent_id, kind, title, content, position, trashed_at, created_at, updated_at"
      ),
    supabase
      .from("database_rows")
      .select(
        "id, user_id, database_id, properties, position, trashed_at, created_at, updated_at"
      )
      .is("trashed_at", null),
    supabase
      .from("items")
      .select(
        "id, user_id, workspace_id, kind, title, notes, due_date, starts_at, ends_at, done, created_at"
      ),
    supabase
      .from("reflections")
      .select("id, user_id, entry_date, mood, prompt, body, created_at")
      .order("entry_date", { ascending: false }),
  ]);

  return (
    <AppShell
      title="Search"
      userEmail={ctx.userEmail}
      aal={ctx.aal}
      workspaces={ctx.workspaces}
    >
      <SearchClient
        workspaces={ctx.workspaces}
        pages={(pagesData as PageRecord[] | null) ?? []}
        rows={(rowsData as DatabaseRow[] | null) ?? []}
        items={(itemsData as ScheduleItem[] | null) ?? []}
        reflections={(reflectionsData as Reflection[] | null) ?? []}
      />
    </AppShell>
  );
}
