import { ok, fail } from "@/lib/api/response";
import { requireUserFromRequest } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  try {
    await requireUserFromRequest(request);
    const wordbooks = await prisma.wordBook.findMany({
      where: {
        isSystem: true,
      },
      include: {
        _count: {
          select: {
            words: true,
          },
        },
      },
      orderBy: [{ isSystem: "desc" }, { createdAt: "asc" }],
    });

    return ok({
      wordbooks: wordbooks.map((item) => ({
        id: item.id,
        name: item.name,
        description: item.description,
        wordCount: item._count.words,
        isSystem: item.isSystem,
      })),
    });
  } catch (error) {
    return fail(error);
  }
}
