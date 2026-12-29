import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  checkRateLimit,
  getClientIp,
  resetRateLimit,
} from "@/lib/rate-limit";

const MAX_MFA_ATTEMPTS = 5;
const MFA_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      factorId?: string;
      code?: string;
    };

    const code = (body.code ?? "").replace(/\s+/g, "");
    let factorId = body.factorId ?? "";

    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { error: "Please enter the 6-digit code from your authenticator app." },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Session expired. Please sign in again." },
        { status: 401 }
      );
    }

    const ip = getClientIp(request);
    const rateKey = `mfa:${user.id}:${ip}`;
    const limit = checkRateLimit(rateKey, MAX_MFA_ATTEMPTS, MFA_WINDOW_MS);

    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Too many 2FA attempts. Please wait ${Math.ceil(
            limit.retryAfterSeconds / 60
          )} minute(s).`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      );
    }

    if (!factorId) {
      const { data: factorsData } = await supabase.auth.mfa.listFactors();
      const verifiedFactor = factorsData?.totp?.find(
        (f) => f.status === "verified"
      );
      if (!verifiedFactor) {
        return NextResponse.json(
          { error: "No authenticator factor found. Please set up 2FA." },
          { status: 400 }
        );
      }
      factorId = verifiedFactor.id;
    }

    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId,
      code,
    });

    if (error) {
      return NextResponse.json(
        { error: "Invalid verification code. Please try again." },
        { status: 401 }
      );
    }

    resetRateLimit(rateKey);

    return NextResponse.json({ ok: true, next: "/" });
  } catch {
    return NextResponse.json(
      { error: "Unable to verify two-factor code." },
      { status: 500 }
    );
  }
}
