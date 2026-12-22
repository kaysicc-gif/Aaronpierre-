import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { AuthPanel } from "@/components/auth-panel";
import { Shell } from "@/components/shell";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { readNext } from "@/lib/club/paths";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>) => ({ next: readNext(search.next) }),
  component: LoginPage,
});

function LoginPage() {
  const { next } = Route.useSearch();
  const { user, isPending } = useCurrentUserState();
  const navigate = useNavigate();
  useEffect(() => {
    if (!isPending && user) void navigate({ to: next });
  }, [isPending, user, next, navigate]);
  return (
    <Shell>
      <AuthPanel mode="login" next={next} />
    </Shell>
  );
}
