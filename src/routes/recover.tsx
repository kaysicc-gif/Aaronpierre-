import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/shell";

export const Route = createFileRoute("/recover")({ component: Recover });

function Recover() {
  return (
    <Shell>
      <div className="wrap max-w-2xl py-16">
        <p className="kicker">Password recovery</p>
        <h1 className="mt-3 text-5xl">Email reset is not switched on.</h1>
        <p className="mt-4 text-muted">
          Email-based password reset is not currently available because a verified mail-delivery service has not been configured. If you are signed in, you can change your password from Account. Never send your password to support.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/login" search={{ next: "/dashboard" }} className="btn btn-gold">Return to sign in</Link>
          <Link to="/account" className="btn btn-line">Change password while signed in</Link>
        </div>
      </div>
    </Shell>
  );
}
