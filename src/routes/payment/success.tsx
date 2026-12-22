import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { RequireUser } from "@/components/guard";
import { Shell, errText } from "@/components/shell";
import { confirmStripe } from "@/lib/club/rpc";

export const Route = createFileRoute("/payment/success")({
  validateSearch: (search: Record<string, unknown>) => ({
    session_id: typeof search.session_id === "string" ? search.session_id : "",
  }),
  component: SuccessPage,
});

function SuccessPage() {
  return (
    <Shell>
      <RequireUser>
        <Success />
      </RequireUser>
    </Shell>
  );
}

function Success() {
  const { session_id } = Route.useSearch();
  const [state, setState] = useState("Checking the card payment with Stripe…");
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!session_id) {
      setState("No checkout session was returned. Membership was not activated.");
      return;
    }
    confirmStripe({ data: session_id })
      .then((result) => {
        if (result.ok) {
          setOk(true);
          setState("Stripe reports this checkout as paid. The membership is active.");
        } else {
          setState(`Stripe has not marked this checkout paid (${result.status}). Membership was not activated.`);
        }
      })
      .catch((error) => setState(errText(error)));
  }, [session_id]);
  return (
    <div className="wrap max-w-2xl py-16">
      <p className="kicker">Card payment</p>
      <h1 className="mt-3 text-5xl">{ok ? "Payment verified." : "Not verified yet."}</h1>
      <p className="mt-4 text-muted">{state}</p>
      <Link to="/dashboard" className="btn btn-gold mt-8">Member desk</Link>
    </div>
  );
}
