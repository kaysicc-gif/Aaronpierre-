import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowDownRight, ArrowUpRight, ShieldCheck, Sparkles } from "lucide-react";
import { Shell } from "@/components/shell";
import { getSite } from "@/lib/club/rpc";
import { TIERS } from "@/lib/club/plans";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const [copy, setCopy] = useState({ kicker: "Membership club", headline: "Aaron Pierre", lede: "A thoughtful space for fans to connect with the work, follow updates and enjoy a more personal community experience." });
  const [notes, setNotes] = useState<{ id: string; title: string; body: string }[]>([]);
  useEffect(() => {
    getSite()
      .then((site) => {
        setCopy({
          kicker: site.content.home_kicker?.body || "Membership club",
          headline: site.content.home_headline?.body || "Aaron Pierre",
          lede: site.content.home_lede?.body || "A thoughtful space for fans to connect with the work, follow updates and enjoy a more personal community experience.",
        });
        setNotes(site.announcements);
      })
      .catch(() => undefined);
  }, []);

  return (
    <Shell>
      <section className="wrap hero-section">
        <div className="hero-copy">
          <p className="kicker">{copy.kicker}</p>
          <h1 className="hero-title">{copy.headline}<span>Fan community</span></h1>
          <p className="hero-lede">{copy.lede}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/membership" className="btn btn-gold">Explore memberships <ArrowUpRight size={17} /></Link>
            <Link to="/register" search={{ next: "/membership" }} className="btn btn-line">Create an account</Link>
          </div>
          <div className="hero-footnote"><ShieldCheck size={17} /><span>Private member accounts · Clear membership terms · Secure sign-in</span></div>
        </div>
        <div className="hero-visual">
          <img src="/community-host.webp" alt="User-provided studio portrait" fetchPriority="high" />
          <div className="hero-image-caption"><span className="caption-dot" /> User-provided studio portrait</div>
          <div className="hero-image-stamp"><Sparkles size={17} /><span>Connect<br />& discover</span></div>
        </div>
      </section>

      <section className="trust-strip">
        <div className="wrap trust-grid">
          <div><span>01</span><p>Made for fans</p></div>
          <div><span>02</span><p>Your own member space</p></div>
          <div><span>03</span><p>Membership details up front</p></div>
        </div>
      </section>

      <section className="wrap py-16 md:py-20">
        <div className="section-heading">
          <div><p className="kicker">Find your place</p><h2 className="mt-3 text-4xl sm:text-5xl">Membership, made personal.</h2></div>
          <Link to="/membership" className="inline-flex items-center gap-2 text-sm text-gold">Compare all tiers <ArrowUpRight size={16} /></Link>
        </div>
        <div className="mt-9 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {TIERS.map((tier, index) => (
            <Link key={tier.id} to="/membership/$tier" params={{ tier: tier.id }} className={`tier-tile tier-tile-${tier.id}`}>
              <span className="tier-index">0{index + 1}</span>
              <h3 className="mt-8 text-2xl">{tier.name}</h3>
              <p className="mt-2 text-sm text-muted">{tier.priceLabel}</p>
              <span className="tier-arrow"><ArrowUpRight size={18} /></span>
            </Link>
          ))}
        </div>
        <p className="mt-4 text-xs text-muted">Review the benefits, duration, price and payment conditions on each membership page before purchasing.</p>
      </section>

      <section className="border-y border-line bg-elevated">
        <div className="wrap grid gap-8 py-14 md:grid-cols-3">
          {[
            ["A space to follow along", "Discover community updates and member information in one place."],
            ["Your account stays yours", "Each member signs in with their own account. Private account information is not displayed on public membership cards."],
            ["Clear status and support", "Membership status changes only after payment confirmation. Support and refund information are available before checkout."],
          ].map(([title, body]) => (
            <article key={title} className="feature-block"><span className="feature-star">✳</span><h2 className="mt-4 text-2xl">{title}</h2><p className="mt-3 text-sm leading-relaxed text-muted">{body}</p></article>
          ))}
        </div>
      </section>

      <section className="wrap grid gap-8 py-16 md:grid-cols-[0.8fr_1.2fr] md:py-20">
        <div><p className="kicker">Community notes</p><h2 className="mt-3 text-4xl">The latest from the desk.</h2><p className="mt-3 text-sm text-muted">Updates published by the site administrators.</p></div>
        {notes.length === 0 ? (
          <div className="empty-note"><p className="text-muted">No public announcements have been posted yet.</p><Link to="/faq" className="mt-4 inline-flex items-center gap-2 text-sm text-gold">Visit the FAQs <ArrowDownRight size={16} /></Link></div>
        ) : (
          <div className="grid gap-3">{notes.map((note) => <article key={note.id} className="panel p-5"><h3 className="text-2xl">{note.title}</h3><p className="mt-2 whitespace-pre-wrap text-sm text-muted">{note.body}</p></article>)}</div>
        )}
      </section>
      <section className="wrap pb-12"><p className="independent-note">Independent fan community. This website is not affiliated with, operated by, or endorsed by Aaron Pierre or his representatives. Membership is for this community experience and does not provide personal access to or guaranteed contact with the actor.</p></section>
    </Shell>
  );
}
