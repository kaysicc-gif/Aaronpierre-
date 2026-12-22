import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { RequireUser } from "@/components/guard";
import { Shell, errText } from "@/components/shell";
import { createInvoice, getPaymentConfig } from "@/lib/club/rpc";
import { tierById } from "@/lib/club/plans";

export const Route = createFileRoute("/checkout/$tier")({ component: CheckoutPage });

function CheckoutPage() {
  return (
    <Shell>
      <RequireUser>
        <Checkout />
      </RequireUser>
    </Shell>
  );
}

function Checkout() {
  const { tier: id } = Route.useParams();
  const tier = tierById(id);
  const navigate = useNavigate();
  const [config, setConfig] = useState<{ addressValid: boolean; stripe: boolean; address: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    getPaymentConfig().then(setConfig).catch((caught) => setError(errText(caught)));
  }, []);

  if (!tier) {
    return (
      <div className="wrap py-16">
        <h1 className="text-4xl">Unknown membership.</h1>
      </div>
    );
  }

  async function pay(method: "bitcoin" | "card" | "gift_card") {
    setBusy(method);
    setError("");
    try {
      const result = await createInvoice({ data: { tier: tier!.id, method } });
      if (!result.ok && result.code === "gift_card_unconfigured") {
        setError("Apple gift cards cannot be redeemed here. No code was taken, and the membership was not activated.");
        return;
      }
      if (!result.ok && result.code === "stripe_unconfigured") {
        setError("Card checkout is not live yet. A Stripe secret key has to be added on the server before Visa or Mastercard can be charged.");
        return;
      }
      if (result.ok && result.method === "card") {
        window.location.href = result.url;
        return;
      }
      if (result.ok && result.method === "bitcoin") {
        await navigate({ to: "/pay/$paymentId", params: { paymentId: result.paymentId } });
      }
    } catch (caught) {
      setError(errText(caught));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="wrap grid gap-8 py-14 md:grid-cols-[0.9fr_1.1fr]">
      <div>
        <p className="kicker">Checkout</p>
        <h1 className="mt-3 text-5xl">{tier.name}</h1>
        <p className="mt-4 font-display text-5xl text-gold tabular-nums">{tier.priceLabel}</p>
        <p className="mt-2 text-muted">USD · 12 months · {tier.summary}</p>
        <Link to="/membership/$tier" params={{ tier: tier.id }} className="mt-6 inline-block text-sm text-gold">
          Review what is included
        </Link>
      </div>
      <div className="grid gap-3">
        <button type="button" className="panel p-5 text-left" disabled={busy !== null || config?.addressValid === false} onClick={() => pay("bitcoin")}>
          <p className="font-display text-2xl">Bitcoin</p>
          <p className="mt-1 text-sm text-muted">
            {config?.addressValid
              ? "Mainnet only. You will get an exact amount, a QR code, and the club address. Membership starts after one confirmation."
              : "Paused — the configured address is not a valid mainnet address."}
          </p>
          <p className="mt-3 text-sm text-gold">{busy === "bitcoin" ? "Quoting the rate…" : "Pay with Bitcoin"}</p>
        </button>
        <button type="button" className="panel p-5 text-left" disabled={busy !== null} onClick={() => pay("card")}>
          <p className="font-display text-2xl">Credit card</p>
          <p className="mt-1 text-sm text-muted">
            {config?.stripe
              ? "Stripe hosted checkout. Visa and Mastercard where Stripe supports them. The club never sees the card number."
              : "Stripe is not configured on this server yet, so a card cannot be charged."}
          </p>
          <p className="mt-3 text-sm text-gold">{busy === "card" ? "Opening checkout…" : "Pay by card"}</p>
        </button>
        <button type="button" className="panel p-5 text-left" disabled={busy !== null} onClick={() => pay("gift_card")}>
          <p className="font-display text-2xl">Apple Gift Card</p>
          <p className="mt-1 text-sm text-muted">Unavailable. Apple has no merchant redemption API. Do not type a code or PIN — this club will not store one.</p>
          <p className="mt-3 text-sm text-gold">{busy === "gift_card" ? "Recording…" : "See why this is closed"}</p>
        </button>
        {error ? <p className="text-sm text-danger">{error}</p> : null}
      </div>
    </div>
  );
}
