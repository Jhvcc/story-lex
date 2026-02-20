import { redirect } from "next/navigation";

import { getOptionalServerUser } from "@/lib/auth/session";

export const requirePageUser = async (locale: string, nextPath: string) => {
  const user = await getOptionalServerUser();
  if (!user) {
    redirect(`/${locale}/login?next=${encodeURIComponent(nextPath)}`);
  }

  if (user.status !== "active") {
    redirect(`/${locale}/login?error=blocked`);
  }

  return user;
};
