import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { TIERS } from "@/lib/club/plans";

export const Route = createFileRoute("/membership/")({ component: Membership });

function Membership() {
  const rows = Array.from(new Set(TIERS.flatMap((tier) => [...tier.benefits])));
  return (
    <Shell>
      <div className="wrap py-14">
        <p className="kicker">Membership</p>
        <h1 className="mt-3 max-w-3xl text-5xl sm:text-6xl">Choose a year at the desk.</h1>
        <p className="mt-4 max-w-2xl text-muted">Prices are fixed. An upgrade charges the listed price of the new tier and keeps any time you already have, with at least twelve months from today.</p>
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          {TIERS.map((tier) => (
            <article key={tier.id} className="panel flex flex-col p-6">
              <p className="kicker">{tier.kicker}</p>
              <div className="mt-3 flex items-end justify-between gap-3">
                <h2 className="text-4xl">{tier.name}</h2>
                <p className="font-display text-3xl text-gold tabular-nums">{tier.priceLabel}</p>
              </div>
              <p className="mt-3 text-muted">{tier.summary}</p>
              <ul className="mt-4 grid flex-1 gap-2 text-sm">
                {tier.benefits.map((benefit) => (
                  <li key={benefit} className="border-t border-line pt-2">{benefit}</li>
                ))}
              </ul>
              <Link to="/checkout/$tier" params={{ tier: tier.id }} className="btn btn-gold mt-6">
                Continue to checkout
              </Link>
            </article>
          ))}
        </div>
        <div className="mt-12 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">Membership comparison</caption>
            <thead className="text-muted">
              <tr>
                <th className="py-2 font-medium">Included</th>
                {TIERS.map((tier) => (
                  <th key={tier.id} className="py-2 font-medium">{tier.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((benefit) => (
                <tr key={benefit} className="border-t border-line">
                  <th className="py-3 pr-4 font-normal">{benefit}</th>
                  {TIERS.map((tier) => (
                    <td key={tier.id} className="py-3 text-gold">{(tier.benefits as readonly string[]).includes(benefit) ? "Yes" : "—"}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Shell>
  );
}
