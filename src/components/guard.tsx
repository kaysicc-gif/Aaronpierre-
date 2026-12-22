import type { ReactNode } from "react";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

export function RequireUser({ children }: { children: ReactNode }) {
  const { user, isPending } = useCurrentUserState();
  if (isPending) return <p className="wrap py-24 text-muted">Loading your desk…</p>;
  if (!user) return <RedirectToSignIn />;
  return <>{children}</>;
}
