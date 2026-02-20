import { prisma } from "@/lib/db/prisma";

export const getStoryById = async (storyId: string) => {
  return prisma.story.findUnique({
    where: { id: storyId },
    include: {
      paragraphs: {
        orderBy: {
          paragraphIndex: "asc",
        },
      },
      storyWords: {
        include: {
          word: true,
        },
      },
      feedback: {
        orderBy: {
          createdAt: "desc",
        },
      },
    },
  });
};

export const getRecentStories = async (limit = 10, userId?: string) => {
  return prisma.story.findMany({
    where: userId
      ? {
          userId,
        }
      : undefined,
    include: {
      paragraphs: {
        orderBy: {
          paragraphIndex: "asc",
        },
        take: 1,
      },
    },
    orderBy: {
      createdAt: "desc",
    },
    take: limit,
  });
};
