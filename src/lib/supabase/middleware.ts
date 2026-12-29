import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = new Set([
  "/login",
  "/forgot-password",
  "/reset-password",
  "/auth/callback",
]);

function isPublicRoute(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) return true;
  if (pathname.startsWith("/api/auth/")) return true;
  return false;
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Allow rendering setup guidance if env vars are not configured yet
  if (!url || !anonKey) {
    return supabaseResponse;
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isMfaRoute =
    pathname === "/mfa-verify" || pathname === "/mfa-setup";

  // 1. Unauthenticated visitors can only access login & password-reset routes
  if (!user) {
    if (isPublicRoute(pathname)) {
      return supabaseResponse;
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    return NextResponse.redirect(loginUrl);
  }

  // Allow password reset and auth callback even while signed in (during recovery flow)
  if (pathname === "/reset-password" || pathname === "/auth/callback" || pathname.startsWith("/api/auth/")) {
    return supabaseResponse;
  }

  // 2. Check 2FA (AAL2) status for signed-in users
  const { data: aalData } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const currentLevel = aalData?.currentLevel;

  if (currentLevel !== "aal2") {
    const { data: factorsData } = await supabase.auth.mfa.listFactors();
    const hasVerifiedTotp = Boolean(
      factorsData?.totp?.some((f) => f.status === "verified")
    );

    const targetPath = hasVerifiedTotp ? "/mfa-verify" : "/mfa-setup";
    if (pathname !== targetPath) {
      const mfaUrl = request.nextUrl.clone();
      mfaUrl.pathname = targetPath;
      return NextResponse.redirect(mfaUrl);
    }
    return supabaseResponse;
  }

  // 3. Fully authenticated (AAL2): redirect away from login or MFA screens
  if (pathname === "/login" || pathname === "/forgot-password" || isMfaRoute) {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = "/";
    return NextResponse.redirect(homeUrl);
  }

  return supabaseResponse;
}
