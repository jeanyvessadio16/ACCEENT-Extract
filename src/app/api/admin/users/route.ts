import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/supabase/auth";

export async function GET() {
  await connection();
  const auth = await requireAuth(["ADMIN"]);
  if ("response" in auth) return auth.response;

  try {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        createdAt: true,
      },
    });

    return Response.json({ users });
  } catch (error) {
    console.error("[GET /api/admin/users]", error);
    return Response.json(
      { error: "Impossible de charger les utilisateurs." },
      { status: 500 }
    );
  }
}
