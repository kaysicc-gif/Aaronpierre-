import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { MemberCard, isTier } from "@/components/member-card";
import { RequireUser } from "@/components/guard";
import { Shell, errText } from "@/components/shell";
import { getMe, replaceCard } from "@/lib/club/rpc";
import { tierById } from "@/lib/club/plans";

export const Route = createFileRoute("/dashboard/card")({ component: CardPage });

function CardPage() {
  return (
    <Shell>
      <RequireUser>
        <CardDesk />
      </RequireUser>
    </Shell>
  );
}

function CardDesk() {
  const [me, setMe] = useState<Awaited<ReturnType<typeof getMe>> | null>(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  function load() {
    getMe().then(setMe).catch((caught) => setError(errText(caught)));
  }
  useEffect(load, []);
  const card = me?.card;
  const tier = card && isTier(card.tier) ? card.tier : null;
  const expired = card ? Date.parse(card.expires_at) < Date.now() : false;
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return (
    <div className="wrap grid max-w-3xl gap-6 py-12">
      <div>
        <p className="kicker">Digital card</p>
        <h1 className="mt-2 text-5xl">Your membership card</h1>
      </div>
      {tier && card ? (
        <MemberCard
          draw={{
            tier,
            tierName: tierById(tier)?.name ?? tier,
            name: me?.profile?.display_name || me?.name || "Member",
            number: card.membership_number,
            issued: card.issued_at.slice(0, 10),
            expires: card.expires_at.slice(0, 10),
            status: expired || card.status !== "active" ? "expired" : "active",
            verifyUrl: `${origin}/verify/${card.verify_token}`,
          }}
        />
      ) : (
        <p className="text-muted">A card is issued after a payment is verified. <Link to="/membership" className="text-gold">Choose a membership</Link>.</p>
      )}
      {card ? (
        <button
          type="button"
          className="btn btn-line w-fit"
          onClick={() => {
            replaceCard()
              .then((result) => { setMsg(`Replacement issued. New number ${result.number}. The old QR code no longer verifies.`); load(); })
              .catch((caught) => setError(errText(caught)));
          }}
        >
          Replace card
        </button>
      ) : null}
      {msg ? <p className="text-ok">{msg}</p> : null}
      {error ? <p className="text-danger">{error}</p> : null}
    </div>
  );
}
