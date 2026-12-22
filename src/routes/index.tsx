import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { getSite } from "@/lib/club/rpc";
import { TIERS } from "@/lib/club/plans";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const [copy, setCopy] = useState({ kicker: "Membership club", headline: "Aaron Pierre", lede: "" });
  const [notes, setNotes] = useState<{ id: string; title: string; body: string }[]>([]);
  useEffect(() => {
    getSite()
      .then((site) => {
        setCopy({
          kicker: site.content.home_kicker?.body || "Membership club",
          headline: site.content.home_headline?.body || "Aaron Pierre",
          lede: site.content.home_lede?.body || "",
        });
        setNotes(site.announcements);
      })
      .catch(() => undefined);
  }, []);

  return (
    <Shell>
      <section className="wrap grid items-end gap-10 py-16 md:grid-cols-[1.4fr_0.8fr] md:py-24">
        <div>
          <p className="kicker">{copy.kicker}</p>
          <h1 className="mt-4 text-6xl leading-[0.9] sm:text-8xl">
            {copy.headline}
            <span className="mt-2 block text-3xl text-gold italic sm:text-5xl">Fan Club</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted">{copy.lede}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/membership" className="btn btn-gold">
              View memberships
            </Link>
            <Link to="/register" search={{ next: "/membership" }} className="btn btn-line">
              Create account
            </Link>
          </div>
        </div>
        <aside className="panel p-6">
          <p className="kicker">Four desks</p>
          <ul className="mt-4 divide-y divide-line">
            {TIERS.map((tier) => (
              <li key={tier.id} className="flex items-baseline justify-between gap-4 py-3">
                <Link to="/membership/$tier" params={{ tier: tier.id }} className="font-display text-2xl">
                  {tier.name}
                </Link>
                <span className="tabular-nums text-gold">{tier.priceLabel}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-muted">Twelve months. USD. Card or Bitcoin. No gift cards.</p>
        </aside>
      </section>
      <section className="border-y border-line bg-elevated">
        <div className="wrap grid gap-8 py-14 md:grid-cols-3">
          {[
            ["Verified, or it does not count", "A membership starts after a confirmed Bitcoin payment or a Stripe charge marked paid. The success screen alone does nothing."],
            ["A card you can check", "Each member gets a numbered card with a QR code. Anyone can open it and see status, without seeing your email."],
            ["Meetings are requests", "Platinum can ask for an in-person meeting. An administrator records a confirmation only when an arrangement actually exists."],
          ].map(([title, body]) => (
            <article key={title}>
              <h2 className="text-3xl">{title}</h2>
              <p className="mt-3 text-muted">{body}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="wrap py-14">
        <p className="kicker">Announcements</p>
        {notes.length === 0 ? (
          <p className="mt-4 max-w-xl text-muted">No public notes yet. Members will see tier announcements on their desk once an administrator publishes them.</p>
        ) : (
          <div className="mt-6 grid gap-4">
            {notes.map((note) => (
              <article key={note.id} className="panel p-5">
                <h2 className="text-2xl">{note.title}</h2>
                <p className="mt-2 whitespace-pre-wrap text-muted">{note.body}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </Shell>
  );
}
