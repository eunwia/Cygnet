import { SwanLogo } from "@/components/SwanLogo";

export function SupabaseSetupCard() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--bg)] text-[var(--text)] p-6">
      <div className="max-w-md w-full rounded-2xl border border-[var(--border)] bg-[var(--card)] p-7 text-center">
        <div className="mx-auto h-12 w-12 rounded-2xl bg-[var(--header)] border border-[var(--border)] flex items-center justify-center mb-4">
          <SwanLogo size={28} />
        </div>
        <h1 className="text-xl font-semibold tracking-tight">
          Cygnet needs Supabase keys
        </h1>
        <p className="text-sm text-[var(--text-muted)] mt-2">
          Copy <code>.env.example</code> to <code>.env.local</code>, add your{" "}
          <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, and restart the dev
          server.
        </p>
      </div>
    </div>
  );
}
