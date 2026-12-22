import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Shell, errText } from "@/components/shell";
import { verifyMembership } from "@/lib/club/rpc";
import { tierById } from "@/lib/club/plans";

export const Route = createFileRoute("/verify/$token")({ component: VerifyPage });

function VerifyPage() {
  const { token } = Route.useParams();
  const [error, setError] = useState("");
  const [card, setCard] = useState<Awaited<ReturnType<typeof verifyMembership>> | null>(null);
  useEffect(() => {
    verifyMembership({ data: token })
      .then(setCard)
      .catch((caught) => setError(errText(caught)));
  }, [token]);
  const tier = card && card.found ? tierById(card.tier) : null;
  return (
    <Shell>
      <div className="wrap max-w-xl py-16">
        <p className="kicker">Card check</p>
        <h1 className="mt-3 text-5xl">Membership verification</h1>
        {error ? <p className="mt-4 text-danger">{error}</p> : null}
        {!card ? <p className="mt-6 text-muted">Looking up this card…</p> : null}
        {card && !card.found ? <p className="mt-6 text-muted">No card matches this QR code.</p> : null}
        {card && card.found ? (
          <dl className="panel mt-6 grid gap-3 p-5">
            <div><dt className="text-sm text-muted">Status</dt><dd className="font-display text-3xl capitalize">{card.state}</dd></div>
            <div><dt className="text-sm text-muted">Name</dt><dd>{card.name}</dd></div>
            <div><dt className="text-sm text-muted">Tier</dt><dd>{tier?.name ?? card.tier}</dd></div>
            <div><dt className="text-sm text-muted">Number</dt><dd className="font-mono">{card.number}</dd></div>
            <div><dt className="text-sm text-muted">Issued</dt><dd>{card.issuedAt.slice(0, 10)}</dd></div>
            <div><dt className="text-sm text-muted">Expires</dt><dd>{card.expiresAt.slice(0, 10)}</dd></div>
          </dl>
        ) : null}
      </div>
    </Shell>
  );
}
