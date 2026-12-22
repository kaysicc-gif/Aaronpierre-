import { createFileRoute } from "@tanstack/react-router";
import { AuthPanel } from "@/components/auth-panel";
import { Shell } from "@/components/shell";
import { readNext } from "@/lib/club/paths";

export const Route = createFileRoute("/register")({
  validateSearch: (search: Record<string, unknown>) => ({ next: readNext(search.next) }),
  component: () => {
    const { next } = Route.useSearch();
    return (
      <Shell>
        <AuthPanel mode="register" next={next} />
      </Shell>
    );
  },
});
