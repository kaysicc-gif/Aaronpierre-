import { createFileRoute, Link } from "@tanstack/react-router";
import { AuthPanel } from "@/components/auth-panel";
import { Shell } from "@/components/shell";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

export const Route = createFileRoute("/admin/login")({ component: AdminLogin });

function AdminLogin() {
  const { user, isPending } = useCurrentUserState();
  return (
    <Shell>
      {isPending ? <p className="wrap py-16 text-muted">Loading…</p> : null}
      {!isPending && user ? (
        <div className="wrap py-16">
          <p className="text-muted">You are signed in. The desk still asks for the administrator passphrase.</p>
          <Link to="/admin" className="btn btn-gold mt-4">Open administrator desk</Link>
        </div>
      ) : null}
      {!isPending && !user ? <AuthPanel mode="login" next="/admin" /> : null}
    </Shell>
  );
}