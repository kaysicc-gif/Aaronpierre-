import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { RequireUser } from "@/components/guard";
import { Shell, errText } from "@/components/shell";
import { getMe, markRead, requestRefund } from "@/lib/club/rpc";
import { tierById } from "@/lib/club/plans";

export const Route = createFileRoute("/dashboard/")({ component: DashboardPage });

function DashboardPage() {
  return (
    <Shell>
      <RequireUser>
        <Desk />
      </RequireUser>
    </Shell>
  );
}

function Desk() {
  const [me, setMe] = useState<Awaited<ReturnType<typeof getMe>> | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  function load() {
    getMe().then(setMe).catch((caught) => setError(errText(caught)));
  }
  useEffect(load, []);

  const sub = me?.subscription;
  const active = Boolean(sub && sub.status === "active" && Date.parse(sub.ends_at) > Date.now());
  const plan = sub ? tierById(sub.tier) : null;

  return (
    <div className="wrap grid gap-8 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="kicker">Member desk</p>
          <h1 className="mt-2 text-5xl">{me?.profile?.display_name || me?.name || "Member"}</h1>
          <p className="mt-2 text-sm text-muted">{me?.email} · email {me?.emailVerified ? "verified by the provider" : "not marked verified — verification mail is not configured"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/dashboard/card" className="btn btn-gold">Digital card</Link>
          <Link to="/account" className="btn btn-line">Profile</Link>
          <Link to="/meetings" className="btn btn-line">Meetings</Link>
        </div>
      </div>
      {me?.profile?.suspended ? <p className="text-danger">This account is suspended. Purchases are blocked.</p> : null}
      <section className="panel p-5">
        <p className="kicker">Membership</p>
        {active && plan && sub ? (
          <>
            <h2 className="mt-2 text-4xl">{plan.name}</h2>
            <p className="mt-2 text-muted">Active through {sub.ends_at.slice(0, 10)}. Number {me?.profile?.membership_number ?? "pending"}.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to="/checkout/$tier" params={{ tier: sub.tier }} className="btn btn-line">Renew</Link>
              <Link to="/membership" className="btn btn-line">Upgrade</Link>
            </div>
          </>
        ) : (
          <>
            <h2 className="mt-2 text-3xl">No active membership</h2>
            <Link to="/membership" className="btn btn-gold mt-4">Choose a tier</Link>
          </>
        )}
      </section>
      <section>
        <h2 className="text-3xl">Notices</h2>
        <div className="mt-3 grid gap-3">
          {me?.notifications.length ? me.notifications.map((item) => (
            <article key={item.id} className="panel p-4">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-xl">{item.title}</h3>
                {!item.read ? (
                  <button type="button" className="text-sm text-gold" onClick={() => markRead({ data: item.id }).then(load)}>
                    Mark read
                  </button>
                ) : null}
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{item.body}</p>
            </article>
          )) : <p className="text-muted">No notices yet.</p>}
        </div>
      </section>
      <section>
        <h2 className="text-3xl">Payments</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-muted"><tr><th className="py-2">When</th><th>Tier</th><th>Method</th><th>USD</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {me?.payments.map((payment) => (
                <tr key={payment.id} className="border-t border-line">
                  <td className="py-3">{payment.created_at.slice(0, 10)}</td>
                  <td>{payment.tier}</td>
                  <td>{payment.method}</td>
                  <td className="tabular-nums">${payment.amount_usd_cents / 100}</td>
                  <td>{payment.status}</td>
                  <td className="text-right">
                    {payment.method === "bitcoin" ? <Link to="/pay/$paymentId" params={{ paymentId: payment.id }} className="text-gold">Invoice</Link> : null}
                    {payment.status === "verified" ? (
                      <button
                        type="button"
                        className="ml-3 text-gold"
                        onClick={() => {
                          const note = window.prompt("Note for the refund review") ?? "";
                          requestRefund({ data: { paymentId: payment.id, note } }).then(() => { setNote("Refund request recorded. It is not a refund until an administrator completes it."); load(); }).catch((caught) => setError(errText(caught)));
                        }}
                      >
                        Request refund
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {note ? <p className="text-ok">{note}</p> : null}
      {error ? <p className="text-danger">{error}</p> : null}
    </div>
  );
}
