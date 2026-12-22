import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { tierById } from "@/lib/club/plans";

export const Route = createFileRoute("/membership/$tier")({ component: TierPage });

function TierPage() {
  const { tier: id } = Route.useParams();
  const tier = tierById(id);
  if (!tier) {
    return (
      <Shell>
        <div className="wrap py-20">
          <h1 className="text-4xl">That tier does not exist.</h1>
          <Link to="/membership" className="btn btn-line mt-6">All memberships</Link>
        </div>
      </Shell>
    );
  }
  return (
    <Shell>
      <div className="wrap grid gap-8 py-14 md:grid-cols-[1.1fr_0.9fr]">
        <div>
          <p className="kicker">{tier.kicker}</p>
          <h1 className="mt-3 text-6xl">{tier.name}</h1>
          <p className="mt-4 text-lg text-muted">{tier.summary}</p>
          <p className="mt-6 font-display text-5xl text-gold tabular-nums">{tier.priceLabel}</p>
          <p className="text-sm text-muted">USD for 12 months</p>
          <Link to="/checkout/$tier" params={{ tier: tier.id }} className="btn btn-gold mt-8">
            Checkout
          </Link>
        </div>
        <ul className="panel divide-y divide-line p-2">
          {tier.benefits.map((benefit) => (
            <li key={benefit} className="px-4 py-3">{benefit}</li>
          ))}
        </ul>
      </div>
    </Shell>
  );
}
