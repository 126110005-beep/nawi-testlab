import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Ends a session that has no profile, which would otherwise bounce between /login and /dashboard. */
export async function GET(request: NextRequest) {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (user) {
    const { data } = await db.from("profiles").select("id").eq("id", user.id).maybeSingle();
    if (data) return NextResponse.redirect(new URL("/dashboard", request.url));
    await db.auth.signOut({ scope: "local" });
  }
  return NextResponse.redirect(new URL("/login?error=no-profile", request.url));
}
