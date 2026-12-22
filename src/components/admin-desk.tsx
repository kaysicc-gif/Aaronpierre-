import { useEffect, useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { errText } from "@/components/shell";
import {
  adminBundle,
  adminMeetings,
  adminOverview,
  adminPayments,
  adminMembers,
  adminRecordBtcRefund,
  adminRefundCard,
  adminRefreshBitcoin,
  adminSaveAnnouncement,
  adminSaveContent,
  adminSaveFaq,
  adminSaveGallery,
  adminSetTicket,
  adminUpdateMeeting,
  adminUpdateMember,
  bootstrapAdmin,
  getAccessFlags,
  unlockAdmin,
} from "@/lib/club/rpc";

const KEY = "apfc-step";

type Tab = "overview" | "members" | "payments" | "meetings" | "content" | "queue";

export function AdminDesk() {
  const [flags, setFlags] = useState<{ isAdmin: boolean; adminCount: number } | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [pass, setPass] = useState("");
  const [bootstrapSecret, setBootstrapSecret] = useState("");
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("overview");

  useEffect(() => {
    const saved = sessionStorage.getItem(KEY);
    if (saved) setToken(saved);
    getAccessFlags().then(setFlags).catch((caught) => setError(errText(caught)));
  }, []);

  async function establish(kind: "boot" | "unlock") {
    setError("");
    try {
      const result = kind === "boot" ? await bootstrapAdmin({ data: { passphrase: pass, bootstrapSecret } }) : await unlockAdmin({ data: pass });
      sessionStorage.setItem(KEY, result.token);
      setToken(result.token);
      setFlags(await getAccessFlags());
      setPass("");
      setBootstrapSecret("");
    } catch (caught) {
      setError(errText(caught));
    }
  }

  if (!flags) return <p className="text-muted">Checking administrator access…</p>;
  if (!flags.isAdmin && flags.adminCount === 0) {
    return (
      <form className="grid max-w-md gap-3" onSubmit={(e) => { e.preventDefault(); void establish("boot"); }}>
        <h1 className="text-4xl">Set up administrator access</h1>
        <p className="text-sm text-muted">Only the site owner with the server-side setup key can claim the first administrator account. Configure ADMIN_BOOTSTRAP_SECRET on the hosting server first. Use a separate passphrase of at least 12 characters for future unlocks.</p>
        <label className="grid gap-1 text-sm">One-time setup key<input className="field" type="password" minLength={24} value={bootstrapSecret} onChange={(e) => setBootstrapSecret(e.target.value)} autoComplete="off" required /></label>
        <label className="grid gap-1 text-sm">Administrator passphrase<input className="field" type="password" minLength={12} value={pass} onChange={(e) => setPass(e.target.value)} placeholder="At least 12 characters" autoComplete="new-password" required /></label>
        <button className="btn btn-gold w-fit" type="submit" disabled={!bootstrapSecret || pass.length < 12}>Set up administrator</button>
        {error ? <p className="text-danger">{error}</p> : null}
      </form>
    );
  }
  if (!flags.isAdmin) return <p>This account is not an administrator.</p>;
  if (!token) {
    return (
      <form className="grid max-w-md gap-3" onSubmit={(e) => { e.preventDefault(); void establish("unlock"); }}>
        <h1 className="text-4xl">Unlock the desk</h1>
        <p className="text-sm text-muted">Enter the administrator passphrase. Authenticator-app codes are not available on this sign-in service; use the passphrase plus your signed-in account. Google and X can still enforce their own 2FA.</p>
        <input className="field" type="password" value={pass} onChange={(e) => setPass(e.target.value)} />
        <button className="btn btn-gold w-fit" type="submit">Unlock</button>
        {error ? <p className="text-danger">{error}</p> : null}
      </form>
    );
  }

  const tabs: Tab[] = ["overview", "members", "payments", "meetings", "content", "queue"];
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => (
          <button key={item} type="button" className={item === tab ? "btn btn-gold" : "btn btn-line"} onClick={() => setTab(item)}>
            {item}
          </button>
        ))}
      </div>
      {tab === "overview" ? <Overview token={token} /> : null}
      {tab === "members" ? <Members token={token} /> : null}
      {tab === "payments" ? <Payments token={token} /> : null}
      {tab === "meetings" ? <Meetings token={token} /> : null}
      {tab === "content" ? <Content token={token} /> : null}
      {tab === "queue" ? <Queue token={token} /> : null}
    </div>
  );
}

function Overview({ token }: { token: string }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof adminOverview>> | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    adminOverview({ data: token }).then(setData).catch((caught) => setError(errText(caught)));
  }, [token]);
  if (error) return <p className="text-danger">{error}</p>;
  if (!data) return <p className="text-muted">Loading figures…</p>;
  const dollars = (data.revenueCents / 100).toLocaleString(undefined, { style: "currency", currency: "USD" });
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ["Registrations", data.users],
          ["Active memberships", data.active],
          ["Verified revenue", dollars],
          ["Pending", data.pending],
          ["Failed or refused", data.failed],
        ].map(([label, value]) => (
          <article key={String(label)} className="panel p-4">
            <p className="text-sm text-muted">{label}</p>
            <p className="font-display text-3xl tabular-nums">{value}</p>
          </article>
        ))}
      </div>
      <div className="panel h-64 p-4">
        <p className="text-sm text-muted">Active memberships</p>
        <ResponsiveContainer width="100%" height="85%">
          <BarChart data={data.distribution.length ? data.distribution : [{ tier: "none", count: 0 }]}>
            <XAxis dataKey="tier" stroke="#a39e93" />
            <YAxis allowDecimals={false} stroke="#a39e93" />
            <Tooltip />
            <Bar dataKey="count" fill="#e4d2a4" />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="grid gap-2 text-sm text-muted">
        {data.activity.map((row, index) => (
          <li key={`${row.created_at}-${index}`}>{row.created_at.slice(0, 16)} · {row.action} · {row.detail}</li>
        ))}
      </ul>
    </div>
  );
}

function Members({ token }: { token: string }) {
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<Awaited<ReturnType<typeof adminMembers>>>([]);
  const [error, setError] = useState("");
  function load(next = query) {
    adminMembers({ data: { token, query: next } }).then(setRows).catch((caught) => setError(errText(caught)));
  }
  useEffect(() => { load(""); }, [token]);
  return (
    <div className="grid gap-3">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); load(); }}>
        <input className="field" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name or email" />
        <button className="btn btn-line" type="submit">Search</button>
      </form>
      {error ? <p className="text-danger">{error}</p> : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="text-muted"><tr><th className="py-2">Member</th><th>Tier</th><th>Ends</th><th></th></tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-line align-top">
                <td className="py-3">
                  <p>{row.display_name || row.name}</p>
                  <p className="text-muted">{row.email} · {row.verified ? "verified" : "unverified"}</p>
                </td>
                <td>{row.tier ?? "—"} {row.sub_status ?? ""}</td>
                <td>{row.ends_at?.slice(0, 10) ?? "—"}</td>
                <td className="text-right">
                  <button
                    type="button"
                    className="text-gold"
                    onClick={() => {
                      const endsAt = window.prompt("New expiration ISO date, or leave blank", row.ends_at?.slice(0, 10) ?? "") ?? "";
                      adminUpdateMember({ data: { token, userId: row.id, suspended: !row.suspended, endsAt } })
                        .then(() => load())
                        .catch((caught) => setError(errText(caught)));
                    }}
                  >
                    {row.suspended ? "Reinstate" : "Suspend"} / set date
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Payments({ token }: { token: string }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof adminPayments>> | null>(null);
  const [error, setError] = useState("");
  function load() {
    adminPayments({ data: token }).then(setData).catch((caught) => setError(errText(caught)));
  }
  useEffect(load, [token]);
  if (!data) return <p className="text-muted">{error || "Loading payments…"}</p>;
  return (
    <div className="grid gap-4 text-sm">
      {error ? <p className="text-danger">{error}</p> : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left">
          <thead className="text-muted"><tr><th className="py-2">Payment</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {data.payments.map((payment) => (
              <tr key={payment.id} className="border-t border-line align-top">
                <td className="py-3">
                  <p>{payment.email} · {payment.tier} · {payment.method} · ${payment.amount_usd_cents / 100}</p>
                  <p className="break-all text-muted">{payment.provider_ref} {payment.detail}</p>
                </td>
                <td>{payment.status}</td>
                <td className="space-x-3 text-right text-gold">
                  {payment.method === "bitcoin" ? (
                    <button type="button" onClick={() => adminRefreshBitcoin({ data: { token, paymentId: payment.id } }).then(load).catch((caught) => setError(errText(caught)))}>Recheck chain</button>
                  ) : null}
                  {payment.method === "card" ? (
                    <button type="button" onClick={() => adminRefundCard({ data: { token, paymentId: payment.id } }).then(load).catch((caught) => setError(errText(caught)))}>Refund in Stripe</button>
                  ) : null}
                  {payment.method === "bitcoin" ? (
                    <button
                      type="button"
                      onClick={() => {
                        const note = window.prompt("Outbound transaction or reference you already sent. This does not move bitcoin.");
                        if (!note) return;
                        const cancel = window.confirm("Also cancel the membership funded by this payment?");
                        adminRecordBtcRefund({ data: { token, paymentId: payment.id, note, cancel } }).then(load).catch((caught) => setError(errText(caught)));
                      }}
                    >
                      Record BTC refund sent
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <h2 className="text-2xl">Bitcoin</h2>
        {data.bitcoin.map((row) => (
          <p key={row.payment_id} className="text-muted">{row.txid || "no tx"} · expected {String(row.expected_sats)} · got {String(row.received_sats ?? 0)} · {row.confirmations} conf · {row.status}</p>
        ))}
      </div>
      <div>
        <h2 className="text-2xl">Cards</h2>
        {data.cards.map((row) => <p key={row.payment_id} className="break-all text-muted">{row.stripe_session_id} · {row.stripe_payment_intent} · {row.status}</p>)}
      </div>
      <div>
        <h2 className="text-2xl">Gift-card attempts</h2>
        {data.gifts.length === 0 ? <p className="text-muted">None. Codes are never stored.</p> : data.gifts.map((row) => <p key={row.id} className="text-muted">{row.status}: {row.note}</p>)}
      </div>
    </div>
  );
}

function Meetings({ token }: { token: string }) {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof adminMeetings>>>([]);
  const [error, setError] = useState("");
  function load() {
    adminMeetings({ data: token }).then(setRows).catch((caught) => setError(errText(caught)));
  }
  useEffect(load, [token]);
  return (
    <div className="grid gap-3">
      {error ? <p className="text-danger">{error}</p> : null}
      {rows.map((row) => (
        <article key={row.id} className="panel p-4 text-sm">
          <p>{row.email} · {row.status}</p>
          <p className="mt-2 whitespace-pre-wrap">{row.windows}</p>
          <p className="text-muted">{row.member_note}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {["confirmed", "declined", "cancelled"].map((status) => (
              <button
                key={status}
                type="button"
                className="btn btn-line"
                onClick={() => {
                  const adminNote = window.prompt(`Note for ${status}. A confirmation must name the real date and place.`) ?? "";
                  adminUpdateMeeting({ data: { token, id: row.id, status, adminNote } }).then(load).catch((caught) => setError(errText(caught)));
                }}
              >
                Mark {status}
              </button>
            ))}
          </div>
        </article>
      ))}
    </div>
  );
}

function Content({ token }: { token: string }) {
  const [bundle, setBundle] = useState<Awaited<ReturnType<typeof adminBundle>> | null>(null);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  function load() {
    adminBundle({ data: token }).then(setBundle).catch((caught) => setError(errText(caught)));
  }
  useEffect(load, [token]);
  if (!bundle) return <p className="text-muted">{error || "Loading content…"}</p>;
  return (
    <div className="grid gap-6">
      {bundle.content.map((page) => (
        <form
          key={page.key}
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const next = new FormData(event.currentTarget).get("body");
            adminSaveContent({ data: { token, key: page.key, body: String(next ?? "") } })
              .then(() => setError(""))
              .catch((caught) => setError(errText(caught)));
          }}
        >
          <label className="text-sm text-gold">{page.title}</label>
          <textarea className="field" name="body" defaultValue={page.body} />
          <button className="btn btn-line w-fit" type="submit">Save {page.key}</button>
        </form>
      ))}
      <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); adminSaveAnnouncement({ data: { token, title, body, audience: "public", published: true } }).then(() => { setTitle(""); setBody(""); load(); }).catch((caught) => setError(errText(caught))); }}>
        <h2 className="text-3xl">Announcement</h2>
        <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" />
        <textarea className="field" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Body" />
        <button className="btn btn-gold w-fit" type="submit">Publish publicly</button>
      </form>
      <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); adminSaveFaq({ data: { token, question, answer } }).then(() => { setQuestion(""); setAnswer(""); load(); }).catch((caught) => setError(errText(caught))); }}>
        <h2 className="text-3xl">FAQ</h2>
        <input className="field" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Question" />
        <textarea className="field" value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Answer" />
        <button className="btn btn-line w-fit" type="submit">Add FAQ</button>
      </form>
      <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); adminSaveGallery({ data: { token, title: title || "Still", caption: "", imageUrl, minTier: "silver" } }).then(load).catch((caught) => setError(errText(caught))); }}>
        <h2 className="text-3xl">Photograph</h2>
        <input className="field" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https:// image you have rights to" />
        <button className="btn btn-line w-fit" type="submit">Publish to Silver+</button>
      </form>
      {error ? <p className="text-danger">{error}</p> : null}
    </div>
  );
}

function Queue({ token }: { token: string }) {
  const [bundle, setBundle] = useState<Awaited<ReturnType<typeof adminBundle>> | null>(null);
  const [error, setError] = useState("");
  function load() {
    adminBundle({ data: token }).then(setBundle).catch((caught) => setError(errText(caught)));
  }
  useEffect(load, [token]);
  if (!bundle) return <p className="text-muted">{error || "Loading queue…"}</p>;
  return (
    <div className="grid gap-4">
      <h2 className="text-3xl">Support</h2>
      {bundle.tickets.map((ticket) => (
        <article key={ticket.id} className="panel p-4 text-sm">
          <p>{ticket.email} · {ticket.status} · {ticket.subject}</p>
          <p className="mt-2 whitespace-pre-wrap text-muted">{ticket.body}</p>
          <button type="button" className="mt-2 text-gold" onClick={() => adminSetTicket({ data: { token, id: ticket.id, status: ticket.status === "open" ? "closed" : "open" } }).then(load)}>
            Toggle status
          </button>
        </article>
      ))}
      <h2 className="text-3xl">Audit</h2>
      <ul className="grid gap-1 text-sm text-muted">
        {bundle.auditRows.map((row) => <li key={row.id}>{row.created_at.slice(0, 16)} · {row.action} · {row.entity_id} · {row.detail}</li>)}
      </ul>
      {error ? <p className="text-danger">{error}</p> : null}
    </div>
  );
}
