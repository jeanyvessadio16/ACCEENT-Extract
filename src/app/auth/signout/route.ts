import { createClient } from "@/lib/supabase/server";

export async function POST() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();

  if (error) {
    return Response.json(
      { error: "Impossible de fermer la session." },
      { status: 500 }
    );
  }

  return Response.json({ ok: true });
}
