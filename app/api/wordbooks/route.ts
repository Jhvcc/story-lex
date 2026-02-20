import { ok, fail } from "@/lib/api/response";
import { prisma } from "@/lib/db/prisma";

export async function GET() {
  try {
    const wordbooks = await prisma.wordBook.findMany({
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
