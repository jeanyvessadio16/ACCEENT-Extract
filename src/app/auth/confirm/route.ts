import type { EmailOtpType } from "@supabase/supabase-js";
import { connection, NextResponse } from "next/server";
import { getAppUser } from "@/lib/supabase/auth";
import { sanitizeNextPath } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

export async function GET(request: Request) {
  await connection();

  const url = new URL(request.url);
  const { searchParams } = url;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const code = searchParams.get("code");
  const nextPath = sanitizeNextPath(searchParams.get("next"), "/dashboard");

  const supabase = await createClient();

  if (tokenHash && type && ALLOWED_OTP_TYPES.has(type as EmailOtpType)) {
    const { error } = await supabase.auth.verifyOtp({
      type: type as EmailOtpType,
      token_hash: tokenHash,
    });
    if (!error) {
      await getAppUser();
      return NextResponse.redirect(new URL(nextPath, url.origin));
    }
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      await getAppUser();
      return NextResponse.redirect(new URL(nextPath, url.origin));
    }
  }

  return NextResponse.redirect(new URL("/login?error=confirmation", url.origin));
}
