import { createServerFn } from "@tanstack/react-start";
import { getSql, type Sql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import { assessBitcoinPayment, confirmationsAt, usdToSats } from "@/lib/club/btc";
import { configuredBtcAddress, isValidBtcMainnetAddress } from "@/lib/club/bech32";
import {
  isTierId,
  nextExpiry,
  rejectGiftSecrets,
  tierById,
  tierRank,
  type TierId,
} from "@/lib/club/plans";

type Gate = { userId: string };

const hits = new Map<string, number[]>();

function limit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const prev = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (prev.length >= max) throw new Error("Too many attempts. Wait a moment and try again.");
  prev.push(now);
  hits.set(key, prev);
}

function clip(value: unknown, max: number, label: string): string {
  if (typeof value !== "string") throw new Error(`${label} is required.`);
  const text = value.trim();
  if (!text) throw new Error(`${label} is required.`);
  if (text.length > max) throw new Error(`${label} is too long.`);
  return text;
}

function optionalText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

async function nid(): Promise<string> {
  const { randomBytes } = await import("node:crypto");
  return randomBytes(16).toString("hex");
}

async function sha256(value: string): Promise<string> {
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(value).digest("hex");
}

async function hashPass(pass: string): Promise<string> {
  const { randomBytes, scrypt } = await import("node:crypto");
  const { promisify } = await import("node:util");
  const salt = randomBytes(16).toString("hex");
  const hash = (await promisify(scrypt)(pass, salt, 32)) as Buffer;
  return `scrypt$${salt}$${hash.toString("hex")}`;
}

async function checkPass(pass: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const { scrypt, timingSafeEqual } = await import("node:crypto");
  const { promisify } = await import("node:util");
  const hash = (await promisify(scrypt)(pass, parts[1], 32)) as Buffer;
  const expected = Buffer.from(parts[2] ?? "", "hex");
  if (expected.length !== hash.length) return false;
  return timingSafeEqual(expected, hash);
}

async function audit(sql: Sql, actor: string, action: string, entity: string, entityId: string, detail: string) {
  await sql`insert into audit_logs (id, actor_id, action, entity, entity_id, detail) values (${await nid()}, ${actor}, ${action}, ${entity}, ${entityId}, ${detail.slice(0, 500)})`;
}

async function notify(sql: Sql, userId: string, title: string, body: string) {
  await sql`insert into notifications (id, user_id, title, body) values (${await nid()}, ${userId}, ${title}, ${body})`;
  const rows = await sql<{ email: string }>`select email from "user" where id = ${userId}`;
  const to = rows[0]?.email;
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  if (!to || !key || !from) return;
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to, subject: title, text: body }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    /* in-app notification still stands */
  }
}

async function requireAdmin(sql: Sql, userId: string) {
  const rows = await sql<{ user_id: string }>`select user_id from admins where user_id = ${userId}`;
  if (!rows.length) throw new Error("Administrator access is required.");
}

async function requireStep(sql: Sql, userId: string, token: unknown) {
  await requireAdmin(sql, userId);
  if (typeof token !== "string" || token.length < 20) throw new Error("Unlock the administrator desk first.");
  const hash = await sha256(token);
  const rows = await sql<{ expires_at: string | Date }>`select expires_at from admin_stepups where token_hash = ${hash} and user_id = ${userId}`;
  const exp = rows[0]?.expires_at;
  if (!exp || new Date(exp).getTime() < Date.now()) throw new Error("Administrator unlock expired.");
}

async function ensureProfile(sql: Sql, userId: string) {
  const users = await sql<{ name: string }>`select name from "user" where id = ${userId}`;
  const name = users[0]?.name ?? "";
  await sql`insert into profiles (user_id, display_name) values (${userId}, ${name}) on conflict (user_id) do nothing`;
}

function satsToBtc(sats: number): string {
  const whole = Math.floor(sats / 1e8);
  const frac = (sats % 1e8).toString().padStart(8, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : String(whole);
}

async function btcPrice(): Promise<number> {
  const res = await fetch("https://mempool.space/api/v1/prices", { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error("Bitcoin price is unavailable. Try again shortly.");
  const body = (await res.json()) as { USD?: number };
  if (!body.USD || body.USD <= 0) throw new Error("Bitcoin price is unavailable.");
  return body.USD;
}

async function mintNumber(sql: Sql): Promise<string> {
  const { randomBytes } = await import("node:crypto");
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const bytes = randomBytes(6);
    let tail = "";
    for (let i = 0; i < 6; i += 1) tail += alphabet[bytes[i]! % alphabet.length];
    const number = `AP-${new Date().getUTCFullYear()}-${tail}`;
    const taken = await sql`select user_id from profiles where membership_number = ${number}`;
    if (!taken.length) return number;
  }
  throw new Error("Could not assign a membership number.");
}

async function activatePayment(sql: Sql, paymentId: string) {
  const payments = await sql<{
    id: string;
    user_id: string;
    tier: string;
    status: string;
    amount_usd_cents: number;
  }>`select id, user_id, tier, status, amount_usd_cents from payments where id = ${paymentId}`;
  const payment = payments[0];
  if (!payment) throw new Error("Payment not found.");
  if (payment.status === "verified") return { already: true };
  if (!isTierId(payment.tier)) throw new Error("Unknown tier on payment.");
  const subs = await sql<{ tier: string; ends_at: string; status: string }>`
    select tier, ends_at::text as ends_at, status from subscriptions where user_id = ${payment.user_id}
  `;
  const current = subs[0];
  const now = Date.now();
  const currentEnds = current ? Date.parse(current.ends_at) : null;
  const active = Boolean(current && current.status === "active" && currentEnds && currentEnds > now);
  if (active && current && tierRank(payment.tier) < tierRank(current.tier)) {
    throw new Error("This payment would downgrade an active membership.");
  }
  const endsMs = nextExpiry({
    now,
    currentTier: active && current ? current.tier : null,
    currentEndsAt: active ? currentEnds : null,
    nextTier: payment.tier,
  });
  const endsIso = new Date(endsMs).toISOString();
  const claimed = await sql<{ id: string }>`
    update payments set status = 'verified', updated_at = now()
    where id = ${paymentId} and status in ('pending', 'awaiting_confirmation')
    returning id
  `;
  if (!claimed.length) return { already: true };

  await ensureProfile(sql, payment.user_id);
  const profiles = await sql<{ membership_number: string | null }>`select membership_number from profiles where user_id = ${payment.user_id}`;
  let number = profiles[0]?.membership_number ?? null;
  if (!number) {
    number = await mintNumber(sql);
    await sql`update profiles set membership_number = ${number}, updated_at = now() where user_id = ${payment.user_id}`;
  }
  await sql`
    insert into subscriptions (user_id, tier, status, starts_at, ends_at, payment_id, updated_at)
    values (${payment.user_id}, ${payment.tier}, 'active', now(), ${endsIso}, ${paymentId}, now())
    on conflict (user_id) do update set
      tier = excluded.tier,
      status = 'active',
      ends_at = excluded.ends_at,
      payment_id = excluded.payment_id,
      updated_at = now()
  `;
  const sameTierRenewal = active && current?.tier === payment.tier;
  const existingCards = await sql<{ id: string; verify_token: string }>`
    select id, verify_token from cards where user_id = ${payment.user_id} and status = 'active' order by created_at desc limit 1
  `;
  if (sameTierRenewal && existingCards[0]) {
    await sql`update cards set expires_at = ${endsIso}, tier = ${payment.tier} where id = ${existingCards[0].id}`;
  } else {
    await sql`update cards set status = 'replaced' where user_id = ${payment.user_id} and status = 'active'`;
    const { randomBytes } = await import("node:crypto");
    const token = randomBytes(24).toString("hex");
    await sql`
      insert into cards (id, user_id, tier, membership_number, verify_token, issued_at, expires_at, status)
      values (${await nid()}, ${payment.user_id}, ${payment.tier}, ${number}, ${token}, now(), ${endsIso}, 'active')
    `;
  }
  const label = tierById(payment.tier)?.name ?? payment.tier;
  await notify(
    sql,
    payment.user_id,
    `${label} membership is active`,
    "Your payment was verified. The digital card is on your member desk.",
  );
  await audit(sql, payment.user_id, "membership.activate", "payment", paymentId, payment.tier);
  return { already: false };
}

async function applyChainResult(sql: Sql, paymentId: string, userId: string | null) {
  const rows = await sql<{
    id: string;
    user_id: string;
    status: string;
    txid: string | null;
    address: string;
    expected_sats: number;
    created_at: string;
  }>`
    select p.id, p.user_id, p.status, b.txid, b.address, b.expected_sats, p.created_at::text as created_at
    from payments p
    join bitcoin_transactions b on b.payment_id = p.id
    where p.id = ${paymentId}
  `;
  const row = rows[0];
  if (!row) throw new Error("Bitcoin invoice not found.");
  if (userId && row.user_id !== userId) throw new Error("That invoice belongs to another member.");
  if (!row.txid) throw new Error("Submit the transaction ID first.");
  if (row.status === "verified") {
    return { status: "verified" as const, confirmations: 1, receivedSats: Number(row.expected_sats) };
  }
  const res = await fetch(`https://mempool.space/api/tx/${row.txid}`, { signal: AbortSignal.timeout(12000) });
  if (res.status === 404) throw new Error("That transaction is not on Bitcoin mainnet yet.");
  if (!res.ok) throw new Error("The blockchain lookup failed. Nothing was marked paid.");
  const tx = (await res.json()) as Parameters<typeof assessBitcoinPayment>[0]["tx"];
  const tipRes = await fetch("https://mempool.space/api/blocks/tip/height", { signal: AbortSignal.timeout(8000) });
  const tip = tipRes.ok ? Number(await tipRes.text()) : null;
  const assessed = assessBitcoinPayment({
    tx,
    txid: row.txid,
    address: row.address,
    expectedSats: Number(row.expected_sats),
    invoiceCreatedAtMs: Date.parse(row.created_at),
  });
  const confirmations = assessed.confirmed ? Math.max(1, confirmationsAt(assessed.blockHeight, tip)) : 0;
  const next = assessed.ok ? "verified" : assessed.reason === "unconfirmed" ? "awaiting_confirmation" : "pending";
  await sql`
    update bitcoin_transactions
    set received_sats = ${assessed.receivedSats}, confirmations = ${confirmations}, status = ${assessed.ok ? "confirmed" : assessed.reason}, updated_at = now()
    where payment_id = ${paymentId}
  `;
  if (assessed.reason === "unconfirmed") {
    await sql`update payments set status = 'awaiting_confirmation', updated_at = now() where id = ${paymentId} and status = 'pending'`;
  }
  if (!assessed.ok && assessed.reason !== "unconfirmed") {
    await sql`update payments set detail = ${assessed.reason}, updated_at = now() where id = ${paymentId} and status <> 'verified'`;
  }
  if (assessed.ok) await activatePayment(sql, paymentId);
  return {
    status: assessed.ok ? ("verified" as const) : next,
    reason: assessed.reason,
    confirmations,
    receivedSats: assessed.receivedSats,
    expectedSats: Number(row.expected_sats),
  };
}

export const getPaymentConfig = createServerFn({ method: "GET" }).handler(async () => {
  const address = configuredBtcAddress();
  return {
    address,
    addressValid: isValidBtcMainnetAddress(address),
    stripe: Boolean(process.env.STRIPE_SECRET_KEY),
    giftCard: false,
    email: Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM),
  };
});

export const getSite = createServerFn({ method: "GET" }).handler(async () => {
  const sql = await getSql();
  const contentRows = await sql<{ key: string; title: string; body: string }>`select key, title, body from site_content`;
  const content: Record<string, { title: string; body: string }> = {};
  for (const row of contentRows) content[row.key] = { title: row.title, body: row.body };
  const faqs = await sql<{ id: string; question: string; answer: string }>`select id, question, answer from faqs order by sort_order, question`;
  const announcements = await sql<{ id: string; title: string; body: string; created_at: string }>`
    select id, title, body, created_at::text as created_at from announcements
    where published = true and audience = 'public' order by created_at desc limit 6
  `;
  return { content, faqs, announcements };
});

export const verifyMembership = createServerFn({ method: "GET" })
  .validator((token: string) => {
    if (typeof token !== "string" || !/^[a-f0-9]{48}$/.test(token)) throw new Error("Invalid card.");
    return token;
  })
  .handler(async ({ data: token }) => {
    const sql = await getSql();
    const rows = await sql<{
      tier: string;
      membership_number: string;
      issued_at: string;
      expires_at: string;
      status: string;
      display_name: string;
      suspended: boolean;
    }>`
      select c.tier, c.membership_number, c.issued_at::text as issued_at, c.expires_at::text as expires_at,
             c.status, coalesce(nullif(p.display_name, ''), u.name) as display_name, p.suspended
      from cards c
      join profiles p on p.user_id = c.user_id
      join "user" u on u.id = c.user_id
      where c.verify_token = ${token}
    `;
    const card = rows[0];
    if (!card) return { found: false as const };
    const expired = Date.parse(card.expires_at) < Date.now();
    const state = card.suspended || card.status !== "active" ? "inactive" : expired ? "expired" : "active";
    return {
      found: true as const,
      name: card.display_name,
      tier: card.tier,
      number: card.membership_number,
      issuedAt: card.issued_at,
      expiresAt: card.expires_at,
      state,
    };
  });

export const getAccessFlags = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { userId } = context as Gate;
    const sql = await getSql();
    const admins = await sql<{ n: number }>`select count(*)::int as n from admins`;
    const mine = await sql`select user_id from admins where user_id = ${userId}`;
    return { isAdmin: mine.length > 0, adminCount: Number(admins[0]?.n ?? 0) };
  });

export const getMe = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { userId } = context as Gate;
    const sql = await getSql();
    await ensureProfile(sql, userId);
    const users = await sql<{ name: string; email: string; emailVerified: boolean }>`
      select name, email, "emailVerified" from "user" where id = ${userId}
    `;
    const profiles = await sql<{
      display_name: string;
      avatar_data: string | null;
      suspended: boolean;
      membership_number: string | null;
    }>`select display_name, avatar_data, suspended, membership_number from profiles where user_id = ${userId}`;
    const subs = await sql<{ tier: string; status: string; starts_at: string; ends_at: string }>`
      select tier, status, starts_at::text as starts_at, ends_at::text as ends_at from subscriptions where user_id = ${userId}
    `;
    const cards = await sql<{
      tier: string;
      membership_number: string;
      verify_token: string;
      issued_at: string;
      expires_at: string;
      status: string;
    }>`
      select tier, membership_number, verify_token, issued_at::text as issued_at, expires_at::text as expires_at, status
      from cards where user_id = ${userId} and status = 'active' order by created_at desc limit 1
    `;
    const payments = await sql<{
      id: string;
      tier: string;
      method: string;
      amount_usd_cents: number;
      status: string;
      created_at: string;
      detail: string;
    }>`
      select id, tier, method, amount_usd_cents, status, created_at::text as created_at, detail
      from payments where user_id = ${userId} order by created_at desc limit 20
    `;
    const notifications = await sql<{ id: string; title: string; body: string; read: boolean; created_at: string }>`
      select id, title, body, read, created_at::text as created_at from notifications
      where user_id = ${userId} order by created_at desc limit 20
    `;
    const user = users[0];
    return {
      name: user?.name ?? "",
      email: user?.email ?? "",
      emailVerified: Boolean(user?.emailVerified),
      profile: profiles[0] ?? null,
      subscription: subs[0] ?? null,
      card: cards[0] ?? null,
      payments,
      notifications,
    };
  });

export const saveProfile = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { displayName?: string; avatarData?: string | null }) => input)
  .handler(async ({ context, data }) => {
    const { userId } = context as Gate;
    const sql = await getSql();
    await ensureProfile(sql, userId);
    const displayName = clip(data.displayName, 80, "Name");
    let avatar: string | null = null;
    if (data.avatarData) {
      if (typeof data.avatarData !== "string" || data.avatarData.length > 120_000) {
        throw new Error("Photo must be a small PNG, JPEG, or WebP.");
      }
      if (!/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=\s]+$/i.test(data.avatarData)) {
        throw new Error("Photo must be a PNG, JPEG, or WebP.");
      }
      avatar = data.avatarData;
    }
    if (avatar) {
      await sql`update profiles set display_name = ${displayName}, avatar_data = ${avatar}, updated_at = now() where user_id = ${userId}`;
    } else {
      await sql`update profiles set display_name = ${displayName}, updated_at = now() where user_id = ${userId}`;
    }
    return { ok: true };
  });

export const createInvoice = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { tier?: string; method?: string; code?: string; pin?: string }) => {
    rejectGiftSecrets(input);
    return input;
  })
  .handler(async ({ context, data }) => {
    const { userId } = context as Gate;
    limit(`invoice:${userId}`, 8, 10 * 60_000);
    if (!isTierId(data.tier ?? "")) throw new Error("Choose a membership tier.");
    const tier = data.tier as TierId;
    const method = data.method;
    if (method !== "bitcoin" && method !== "card" && method !== "gift_card") {
      throw new Error("Choose Bitcoin or card. Gift cards are not accepted.");
    }
    const plan = tierById(tier)!;
    const sql = await getSql();
    await ensureProfile(sql, userId);
    const profiles = await sql<{ suspended: boolean }>`select suspended from profiles where user_id = ${userId}`;
    if (profiles[0]?.suspended) throw new Error("This account is suspended.");
    const subs = await sql<{ tier: string; status: string; ends_at: string }>`
      select tier, status, ends_at::text as ends_at from subscriptions where user_id = ${userId}
    `;
    const current = subs[0];
    if (
      current &&
      current.status === "active" &&
      Date.parse(current.ends_at) > Date.now() &&
      tierRank(tier) < tierRank(current.tier)
    ) {
      throw new Error("A lower tier is available after the current membership ends.");
    }
    const id = await nid();
    if (method === "gift_card") {
      await sql`
        insert into payments (id, user_id, tier, method, amount_usd_cents, status, detail)
        values (${id}, ${userId}, ${tier}, 'gift_card', ${plan.priceCents}, 'rejected', 'provider_unconfigured')
      `;
      await sql`
        insert into gift_card_redemptions (id, user_id, payment_id, status, note)
        values (${await nid()}, ${userId}, ${id}, 'rejected_unconfigured', 'Apple does not provide a merchant redemption API. No code was stored.')
      `;
      await audit(sql, userId, "payment.gift_rejected", "payment", id, tier);
      return { ok: false as const, code: "gift_card_unconfigured" as const, paymentId: id };
    }
    await sql`
      insert into payments (id, user_id, tier, method, amount_usd_cents, status)
      values (${id}, ${userId}, ${tier}, ${method}, ${plan.priceCents}, 'pending')
    `;
    if (method === "bitcoin") {
      const address = configuredBtcAddress();
      if (!isValidBtcMainnetAddress(address)) {
        await sql`update payments set status = 'unavailable', detail = 'invalid_address' where id = ${id}`;
        throw new Error("Bitcoin checkout is paused: the club wallet address is not a valid mainnet address.");
      }
      const price = await btcPrice();
      let sats = usdToSats(plan.priceCents / 100, price);
      const { randomBytes } = await import("node:crypto");
      sats += (randomBytes(2).readUInt16BE(0) % 800) + 50;
      const pending = await sql<{ expected_sats: number }>`
        select expected_sats from bitcoin_transactions where status in ('pending', 'unconfirmed', 'awaiting')
      `;
      const used = new Set(pending.map((row) => Number(row.expected_sats)));
      while (used.has(sats)) sats += 1;
      await sql`
        insert into bitcoin_transactions (id, payment_id, address, expected_sats, status, btc_usd)
        values (${await nid()}, ${id}, ${address}, ${sats}, 'pending', ${price.toFixed(2)})
      `;
      return {
        ok: true as const,
        method: "bitcoin" as const,
        paymentId: id,
        address,
        sats,
        btc: satsToBtc(sats),
        usd: plan.priceCents / 100,
        price,
      };
    }
    const secret = process.env.STRIPE_SECRET_KEY;
    if (!secret) {
      await sql`update payments set status = 'unavailable', detail = 'stripe_not_configured' where id = ${id}`;
      return { ok: false as const, code: "stripe_unconfigured" as const, paymentId: id };
    }
    const { getRequest } = await import("@tanstack/react-start/server");
    const origin = new URL(getRequest().url).origin;
    const { default: Stripe } = await import("stripe");
    const stripe = new Stripe(secret);
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      success_url: `${origin}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/checkout/${tier}`,
      client_reference_id: id,
      metadata: { paymentId: id, userId, tier },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: plan.priceCents,
            product_data: { name: `${plan.name} membership — 12 months` },
          },
        },
      ],
    });
    await sql`
      insert into card_transactions (id, payment_id, stripe_session_id, status, amount_cents)
      values (${await nid()}, ${id}, ${session.id}, 'pending', ${plan.priceCents})
    `;
    await sql`update payments set provider_ref = ${session.id} where id = ${id}`;
    if (!session.url) throw new Error("Card checkout did not return a payment page.");
    return { ok: true as const, method: "card" as const, paymentId: id, url: session.url };
  });

export const getInvoice = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((paymentId: string) => clip(paymentId, 64, "Invoice"))
  .handler(async ({ context, data: paymentId }) => {
    const { userId } = context as Gate;
    const sql = await getSql();
    const payments = await sql<{
      id: string;
      tier: string;
      method: string;
      amount_usd_cents: number;
      status: string;
      detail: string;
      created_at: string;
    }>`
      select id, tier, method, amount_usd_cents, status, detail, created_at::text as created_at
      from payments where id = ${paymentId} and user_id = ${userId}
    `;
    const payment = payments[0];
    if (!payment) throw new Error("Invoice not found.");
    const btc = await sql<{
      txid: string | null;
      address: string;
      expected_sats: number;
      received_sats: number | null;
      confirmations: number;
      status: string;
      btc_usd: string | null;
    }>`
      select txid, address, expected_sats, received_sats, confirmations, status, btc_usd
      from bitcoin_transactions where payment_id = ${paymentId}
    `;
    return { payment, bitcoin: btc[0] ?? null, btc: btc[0] ? satsToBtc(Number(btc[0].expected_sats)) : null };
  });

export const submitBitcoinTx = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { paymentId?: string; txid?: string }) => ({
    paymentId: clip(input.paymentId, 64, "Invoice"),
    txid: clip(input.txid, 80, "Transaction").toLowerCase(),
  }))
  .handler(async ({ context, data }) => {
    const { userId } = context as Gate;
    limit(`btc:${userId}`, 12, 10 * 60_000);
    if (!/^[a-f0-9]{64}$/.test(data.txid)) throw new Error("A Bitcoin transaction ID is 64 hex characters.");
    const sql = await getSql();
    const dup = await sql`select payment_id from bitcoin_transactions where txid = ${data.txid} and payment_id <> ${data.paymentId}`;
    if (dup.length) throw new Error("That transaction is already tied to another invoice.");
    const own = await sql<{ status: string }>`
      select p.status from payments p
      join bitcoin_transactions b on b.payment_id = p.id
      where p.id = ${data.paymentId} and p.user_id = ${userId}
    `;
    if (!own[0]) throw new Error("Invoice not found.");
    if (own[0].status === "verified") return { status: "verified" };
    await sql`update bitcoin_transactions set txid = ${data.txid}, updated_at = now() where payment_id = ${data.paymentId} and txid is null`;
    await sql`update bitcoin_transactions set txid = ${data.txid}, updated_at = now() where payment_id = ${data.paymentId}`;
    return applyChainResult(sql, data.paymentId, userId);
  });

export const refreshBitcoin = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((paymentId: string) => clip(paymentId, 64, "Invoice"))
  .handler(async ({ context, data: paymentId }) => {
    const { userId } = context as Gate;
    limit(`refresh:${userId}`, 20, 10 * 60_000);
    const sql = await getSql();
    return applyChainResult(sql, paymentId, userId);
  });

export const confirmStripe = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((sessionId: string) => clip(sessionId, 120, "Session"))
  .handler(async ({ context, data: sessionId }) => {
    const { userId } = context as Gate;
    const secret = process.env.STRIPE_SECRET_KEY;
    if (!secret) throw new Error("Card payments are not configured.");
    const { default: Stripe } = await import("stripe");
    const stripe = new Stripe(secret);
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.metadata?.userId !== userId) throw new Error("That card payment belongs to another account.");
    const paymentId = session.metadata?.paymentId;
    if (!paymentId) throw new Error("Checkout is missing a payment reference.");
    const sql = await getSql();
    const payments = await sql<{ amount_usd_cents: number; status: string; method: string }>`
      select amount_usd_cents, status, method from payments where id = ${paymentId} and user_id = ${userId}
    `;
    const payment = payments[0];
    if (!payment || payment.method !== "card") throw new Error("Card invoice not found.");
    if (session.payment_status !== "paid") {
      return { ok: false as const, status: session.payment_status ?? "unpaid" };
    }
    if (session.amount_total !== payment.amount_usd_cents) {
      throw new Error("Paid amount does not match the invoice. Membership was not activated.");
    }
    const intent = typeof session.payment_intent === "string" ? session.payment_intent : null;
    await sql`
      update card_transactions set status = 'paid', stripe_payment_intent = ${intent}, updated_at = now()
      where payment_id = ${paymentId}
    `;
    await activatePayment(sql, paymentId);
    return { ok: true as const, status: "verified" };
  });

export const requestRefund = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { paymentId?: string; note?: string }) => ({
    paymentId: clip(input.paymentId, 64, "Payment"),
    note: optionalText(input.note, 500),
  }))
  .handler(async ({ context, data }) => {
    const { userId } = context as Gate;
    const sql = await getSql();
    const rows = await sql<{ status: string }>`select status from payments where id = ${data.paymentId} and user_id = ${userId}`;
    if (!rows[0]) throw new Error("Payment not found.");
    if (rows[0].status !== "verified" && rows[0].status !== "refund_requested") {
      throw new Error("Only a verified payment can be submitted for a refund review.");
    }
    await sql`update payments set status = 'refund_requested', detail = ${data.note}, updated_at = now() where id = ${data.paymentId}`;
    await audit(sql, userId, "payment.refund_requested", "payment", data.paymentId, data.note);
    return { ok: true };
  });

export const listGallery = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { userId } = context as Gate;
    const sql = await getSql();
    const subs = await sql<{ tier: string; status: string; ends_at: string }>`
      select tier, status, ends_at::text as ends_at from subscriptions where user_id = ${userId}
    `;
    const sub = subs[0];
    const active = Boolean(sub && sub.status === "active" && Date.parse(sub.ends_at) > Date.now());
    const rank = active && sub ? tierRank(sub.tier) : 0;
    const rows = await sql<{ id: string; title: string; caption: string; image_url: string; min_tier: string }>`
      select id, title, caption, image_url, min_tier from gallery where published = true order by created_at desc
    `;
    return {
      tier: active && sub ? sub.tier : null,
      items: rows.filter((row) => row.min_tier === "public" || tierRank(row.min_tier) <= rank && rank > 0),
    };
  });

export const saveMeeting = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { windows?: string; note?: string }) => ({
    windows: clip(input.windows, 500, "Preferred dates"),
    note: optionalText(input.note, 800),
  }))
  .handler(async ({ context, data }) => {
    const { userId } = context as Gate;
    const sql = await getSql();
    const subs = await sql<{ tier: string; status: string; ends_at: string }>`
      select tier, status, ends_at::text as ends_at from subscriptions where user_id = ${userId}
    `;
    const sub = subs[0];
    if (!sub || sub.tier !== "platinum" || sub.status !== "active" || Date.parse(sub.ends_at) < Date.now()) {
      throw new Error("An active Platinum Elite membership is required to request a meeting.");
    }
    const open = await sql`select id from meetings where user_id = ${userId} and status in ('requested', 'confirmed')`;
    if (open.length) throw new Error("You already have an open meeting request.");
    const id = await nid();
    await sql`
      insert into meetings (id, user_id, status, windows, member_note)
      values (${id}, ${userId}, 'requested', ${data.windows}, ${data.note})
    `;
    await notify(sql, userId, "Meeting request received", "An administrator must confirm a real arrangement. This request is not a booking.");
    await audit(sql, userId, "meeting.request", "meeting", id, data.windows);
    return { ok: true };
  });

export const listMeetings = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { userId } = context as Gate;
    const sql = await getSql();
    return sql<{ id: string; status: string; windows: string; member_note: string; admin_note: string; created_at: string }>`
      select id, status, windows, member_note, admin_note, created_at::text as created_at
      from meetings where user_id = ${userId} order by created_at desc
    `;
  });

export const cancelMeeting = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: string) => clip(id, 64, "Request"))
  .handler(async ({ context, data: id }) => {
    const { userId } = context as Gate;
    const sql = await getSql();
    const rows = await sql`update meetings set status = 'cancelled', updated_at = now() where id = ${id} and user_id = ${userId} and status = 'requested' returning id`;
    if (!rows.length) throw new Error("Only an open request can be cancelled.");
    return { ok: true };
  });

export const replaceCard = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { userId } = context as Gate;
    limit(`card:${userId}`, 3, 24 * 60 * 60_000);
    const sql = await getSql();
    const cards = await sql<{ tier: string; expires_at: string }>`
      select tier, expires_at::text as expires_at from cards where user_id = ${userId} and status = 'active' limit 1
    `;
    const card = cards[0];
    if (!card) throw new Error("There is no active card to replace.");
    if (Date.parse(card.expires_at) < Date.now()) throw new Error("Renew the membership before replacing an expired card.");
    const number = await mintNumber(sql);
    const { randomBytes } = await import("node:crypto");
    const token = randomBytes(24).toString("hex");
    await sql`update cards set status = 'replaced' where user_id = ${userId} and status = 'active'`;
    await sql`update profiles set membership_number = ${number}, updated_at = now() where user_id = ${userId}`;
    await sql`
      insert into cards (id, user_id, tier, membership_number, verify_token, issued_at, expires_at, status)
      values (${await nid()}, ${userId}, ${card.tier}, ${number}, ${token}, now(), ${card.expires_at}, 'active')
    `;
    await audit(sql, userId, "card.replace", "card", number, card.tier);
    return { ok: true, number };
  });

export const sendSupport = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { subject?: string; body?: string }) => ({
    subject: clip(input.subject, 120, "Subject"),
    body: clip(input.body, 2000, "Message"),
  }))
  .handler(async ({ context, data }) => {
    const { userId } = context as Gate;
    limit(`support:${userId}`, 6, 60 * 60_000);
    const sql = await getSql();
    await sql`
      insert into support_tickets (id, user_id, subject, body) values (${await nid()}, ${userId}, ${data.subject}, ${data.body})
    `;
    return { ok: true };
  });

export const markRead = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: string) => clip(id, 64, "Notice"))
  .handler(async ({ context, data: id }) => {
    const { userId } = context as Gate;
    const sql = await getSql();
    await sql`update notifications set read = true where id = ${id} and user_id = ${userId}`;
    return { ok: true };
  });

export const bootstrapAdmin = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { passphrase: string; bootstrapSecret: string }) => ({
    passphrase: clip(input.passphrase, 80, "Passphrase"),
    bootstrapSecret: clip(input.bootstrapSecret, 256, "Administrator setup key"),
  }))
  .handler(async ({ context, data }) => {
    const { userId } = context as Gate;
    if (data.passphrase.length < 12) throw new Error("Use an administrator passphrase of at least 12 characters.");
    limit(`boot:${userId}`, 5, 60 * 60_000);
    const configuredSecret = process.env.ADMIN_BOOTSTRAP_SECRET?.trim();
    if (!configuredSecret || configuredSecret.length < 24) {
      throw new Error("Administrator setup is not configured. The site owner must set ADMIN_BOOTSTRAP_SECRET to a random value of at least 24 characters on the server.");
    }
    const { timingSafeEqual } = await import("node:crypto");
    const suppliedHash = Buffer.from(await sha256(data.bootstrapSecret), "hex");
    const expectedHash = Buffer.from(await sha256(configuredSecret), "hex");
    if (!timingSafeEqual(suppliedHash, expectedHash)) throw new Error("Administrator setup key is not valid.");
    const sql = await getSql();
    const inserted = await sql<{ user_id: string }>`
      with owner_claim as (
        insert into admin_owner_lock (id, user_id)
        values (1, ${userId})
        on conflict do nothing
        returning user_id
      )
      insert into admins (user_id, role, passphrase_hash)
      select user_id, 'owner', ${await hashPass(data.passphrase)} from owner_claim
      returning user_id
    `;
    if (!inserted.length) throw new Error("An administrator already exists. This setup key can only be used once.");
    const token = (await import("node:crypto")).randomBytes(32).toString("hex");
    const exp = new Date(Date.now() + 2 * 60 * 60_000).toISOString();
    await sql`insert into admin_stepups (token_hash, user_id, expires_at) values (${await sha256(token)}, ${userId}, ${exp})`;
    await audit(sql, userId, "admin.bootstrap", "admin", userId, "first administrator");
    return { token };
  });

export const unlockAdmin = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((passphrase: string) => clip(passphrase, 80, "Passphrase"))
  .handler(async ({ context, data: passphrase }) => {
    const { userId } = context as Gate;
    limit(`unlock:${userId}`, 8, 15 * 60_000);
    const sql = await getSql();
    const rows = await sql<{ passphrase_hash: string }>`select passphrase_hash from admins where user_id = ${userId}`;
    if (!rows[0] || !(await checkPass(passphrase, rows[0].passphrase_hash))) {
      throw new Error("Passphrase does not match.");
    }
    const token = (await import("node:crypto")).randomBytes(32).toString("hex");
    const exp = new Date(Date.now() + 2 * 60 * 60_000).toISOString();
    await sql`insert into admin_stepups (token_hash, user_id, expires_at) values (${await sha256(token)}, ${userId}, ${exp})`;
    await audit(sql, userId, "admin.unlock", "admin", userId, "");
    return { token };
  });

async function step(context: Gate, token: string) {
  const sql = await getSql();
  await requireStep(sql, context.userId, token);
  return sql;
}

export const adminOverview = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((token: string) => token)
  .handler(async ({ context, data: token }) => {
    const sql = await step(context as Gate, token);
    const users = await sql<{ n: number }>`select count(*)::int as n from "user"`;
    const active = await sql<{ n: number }>`select count(*)::int as n from subscriptions where status = 'active' and ends_at > now()`;
    const revenue = await sql<{ n: number }>`select coalesce(sum(amount_usd_cents), 0)::int as n from payments where status = 'verified'`;
    const pending = await sql<{ n: number }>`select count(*)::int as n from payments where status in ('pending', 'awaiting_confirmation', 'refund_requested')`;
    const failed = await sql<{ n: number }>`select count(*)::int as n from payments where status in ('failed', 'rejected', 'unavailable')`;
    const dist = await sql<{ tier: string; n: number }>`
      select tier, count(*)::int as n from subscriptions where status = 'active' and ends_at > now() group by tier
    `;
    const activity = await sql<{ action: string; entity: string; detail: string; created_at: string }>`
      select action, entity, detail, created_at::text as created_at from audit_logs order by created_at desc limit 12
    `;
    return {
      users: Number(users[0]?.n ?? 0),
      active: Number(active[0]?.n ?? 0),
      revenueCents: Number(revenue[0]?.n ?? 0),
      pending: Number(pending[0]?.n ?? 0),
      failed: Number(failed[0]?.n ?? 0),
      distribution: dist.map((row) => ({ tier: row.tier, count: Number(row.n) })),
      activity,
    };
  });

export const adminMembers = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { token?: string; query?: string }) => ({
    token: clip(input.token, 80, "Unlock"),
    query: optionalText(input.query, 80),
  }))
  .handler(async ({ context, data }) => {
    const sql = await step(context as Gate, data.token);
    const q = `%${data.query.replace(/[%_\\]/g, "")}%`;
    return sql<{
      id: string;
      name: string;
      email: string;
      verified: boolean;
      display_name: string | null;
      suspended: boolean | null;
      tier: string | null;
      sub_status: string | null;
      ends_at: string | null;
    }>`
      select u.id, u.name, u.email, u."emailVerified" as verified, p.display_name, p.suspended,
             s.tier, s.status as sub_status, s.ends_at::text as ends_at
      from "user" u
      left join profiles p on p.user_id = u.id
      left join subscriptions s on s.user_id = u.id
      where ${data.query} = '' or u.email ilike ${q} or u.name ilike ${q} or p.display_name ilike ${q}
      order by u."createdAt" desc limit 40
    `;
  });

export const adminUpdateMember = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { token?: string; userId?: string; suspended?: boolean; endsAt?: string }) => ({
    token: clip(input.token, 80, "Unlock"),
    userId: clip(input.userId, 80, "Member"),
    suspended: Boolean(input.suspended),
    endsAt: optionalText(input.endsAt, 40),
  }))
  .handler(async ({ context, data }) => {
    const sql = await step(context as Gate, data.token);
    await sql`insert into profiles (user_id, display_name) values (${data.userId}, '') on conflict (user_id) do nothing`;
    await sql`update profiles set suspended = ${data.suspended}, updated_at = now() where user_id = ${data.userId}`;
    if (data.endsAt) {
      const ms = Date.parse(data.endsAt);
      if (Number.isNaN(ms)) throw new Error("Expiration date is invalid.");
      await sql`update subscriptions set ends_at = ${new Date(ms).toISOString()}, updated_at = now() where user_id = ${data.userId}`;
      await sql`update cards set expires_at = ${new Date(ms).toISOString()} where user_id = ${data.userId} and status = 'active'`;
    }
    await audit(sql, (context as Gate).userId, "member.update", "user", data.userId, data.suspended ? "suspended" : "active");
    return { ok: true };
  });

export const adminPayments = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((token: string) => clip(token, 80, "Unlock"))
  .handler(async ({ context, data: token }) => {
    const sql = await step(context as Gate, token);
    const payments = await sql<{
      id: string;
      email: string;
      tier: string;
      method: string;
      amount_usd_cents: number;
      status: string;
      provider_ref: string | null;
      detail: string;
      created_at: string;
    }>`
      select p.id, u.email, p.tier, p.method, p.amount_usd_cents, p.status, p.provider_ref, p.detail, p.created_at::text as created_at
      from payments p join "user" u on u.id = p.user_id
      order by p.created_at desc limit 60
    `;
    const bitcoin = await sql<{ payment_id: string; txid: string | null; expected_sats: number; received_sats: number | null; confirmations: number; status: string }>`
      select payment_id, txid, expected_sats, received_sats, confirmations, status from bitcoin_transactions order by updated_at desc limit 60
    `;
    const cards = await sql<{ payment_id: string; stripe_session_id: string | null; stripe_payment_intent: string | null; status: string }>`
      select payment_id, stripe_session_id, stripe_payment_intent, status from card_transactions order by updated_at desc limit 60
    `;
    const gifts = await sql<{ id: string; user_id: string; status: string; note: string; created_at: string }>`
      select id, user_id, status, note, created_at::text as created_at from gift_card_redemptions order by created_at desc limit 30
    `;
    return { payments, bitcoin, cards, gifts };
  });

export const adminRefreshBitcoin = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { token?: string; paymentId?: string }) => ({
    token: clip(input.token, 80, "Unlock"),
    paymentId: clip(input.paymentId, 64, "Invoice"),
  }))
  .handler(async ({ context, data }) => {
    const sql = await step(context as Gate, data.token);
    return applyChainResult(sql, data.paymentId, null);
  });

export const adminRefundCard = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { token?: string; paymentId?: string }) => ({
    token: clip(input.token, 80, "Unlock"),
    paymentId: clip(input.paymentId, 64, "Payment"),
  }))
  .handler(async ({ context, data }) => {
    const sql = await step(context as Gate, data.token);
    const secret = process.env.STRIPE_SECRET_KEY;
    if (!secret) throw new Error("Stripe is not configured, so a card refund cannot be sent.");
    const rows = await sql<{ stripe_payment_intent: string | null; user_id: string }>`
      select c.stripe_payment_intent, p.user_id
      from payments p join card_transactions c on c.payment_id = p.id
      where p.id = ${data.paymentId} and p.method = 'card' and p.status in ('verified', 'refund_requested')
    `;
    const row = rows[0];
    if (!row?.stripe_payment_intent) throw new Error("No Stripe payment intent is stored for that charge.");
    const { default: Stripe } = await import("stripe");
    const stripe = new Stripe(secret);
    const refund = await stripe.refunds.create({ payment_intent: row.stripe_payment_intent });
    await sql`update payments set status = 'refunded', detail = ${refund.id}, updated_at = now() where id = ${data.paymentId}`;
    await sql`update card_transactions set status = 'refunded', updated_at = now() where payment_id = ${data.paymentId}`;
    await sql`update subscriptions set status = 'cancelled', updated_at = now() where user_id = ${row.user_id} and payment_id = ${data.paymentId}`;
    await sql`update cards set status = 'revoked' where user_id = ${row.user_id} and status = 'active' and not exists (
      select 1 from subscriptions s where s.user_id = ${row.user_id} and s.status = 'active' and s.ends_at > now()
    )`;
    await notify(sql, row.user_id, "Card payment refunded", "Stripe accepted the refund. If this payment funded your current term, the membership is cancelled.");
    await audit(sql, (context as Gate).userId, "payment.refund_card", "payment", data.paymentId, refund.id);
    return { ok: true, refundId: refund.id };
  });

export const adminRecordBtcRefund = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { token?: string; paymentId?: string; note?: string; cancel?: boolean }) => ({
    token: clip(input.token, 80, "Unlock"),
    paymentId: clip(input.paymentId, 64, "Payment"),
    note: clip(input.note, 300, "Outbound reference"),
    cancel: Boolean(input.cancel),
  }))
  .handler(async ({ context, data }) => {
    const sql = await step(context as Gate, data.token);
    const rows = await sql<{ user_id: string; method: string }>`
      select user_id, method from payments where id = ${data.paymentId} and status in ('verified', 'refund_requested')
    `;
    if (!rows[0] || rows[0].method !== "bitcoin") throw new Error("Only a verified Bitcoin payment can be marked refunded.");
    await sql`update payments set status = 'refund_recorded', detail = ${data.note}, updated_at = now() where id = ${data.paymentId}`;
    if (data.cancel) {
      await sql`update subscriptions set status = 'cancelled', updated_at = now() where user_id = ${rows[0].user_id} and payment_id = ${data.paymentId}`;
    }
    await audit(sql, (context as Gate).userId, "payment.refund_btc_recorded", "payment", data.paymentId, data.note);
    return { ok: true };
  });

export const adminMeetings = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((token: string) => clip(token, 80, "Unlock"))
  .handler(async ({ context, data: token }) => {
    const sql = await step(context as Gate, token);
    return sql<{
      id: string;
      email: string;
      status: string;
      windows: string;
      member_note: string;
      admin_note: string;
      created_at: string;
    }>`
      select m.id, u.email, m.status, m.windows, m.member_note, m.admin_note, m.created_at::text as created_at
      from meetings m join "user" u on u.id = m.user_id
      order by m.created_at desc limit 40
    `;
  });

export const adminUpdateMeeting = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { token?: string; id?: string; status?: string; adminNote?: string }) => {
    const status = clip(input.status, 20, "Status");
    if (!["requested", "declined", "cancelled", "confirmed"].includes(status)) throw new Error("Unknown status.");
    return {
      token: clip(input.token, 80, "Unlock"),
      id: clip(input.id, 64, "Request"),
      status,
      adminNote: clip(input.adminNote, 500, "Arrangement note"),
    };
  })
  .handler(async ({ context, data }) => {
    if (data.status === "confirmed" && data.adminNote.length < 8) {
      throw new Error("Write the real date and place before recording a confirmation.");
    }
    const sql = await step(context as Gate, data.token);
    const rows = await sql<{ user_id: string }>`select user_id from meetings where id = ${data.id}`;
    if (!rows[0]) throw new Error("Request not found.");
    await sql`update meetings set status = ${data.status}, admin_note = ${data.adminNote}, updated_at = now() where id = ${data.id}`;
    await notify(
      sql,
      rows[0].user_id,
      data.status === "confirmed" ? "Meeting arrangement recorded" : "Meeting request updated",
      data.adminNote,
    );
    await audit(sql, (context as Gate).userId, "meeting.update", "meeting", data.id, data.status);
    return { ok: true };
  });

export const adminBundle = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((token: string) => clip(token, 80, "Unlock"))
  .handler(async ({ context, data: token }) => {
    const sql = await step(context as Gate, token);
    const [content, announcements, faqs, gallery, tickets, auditRows] = await Promise.all([
      sql<{ key: string; title: string; body: string }>`select key, title, body from site_content order by key`,
      sql<{ id: string; title: string; body: string; audience: string; published: boolean }>`
        select id, title, body, audience, published from announcements order by created_at desc limit 30
      `,
      sql<{ id: string; question: string; answer: string; sort_order: number }>`select id, question, answer, sort_order from faqs order by sort_order`,
      sql<{ id: string; title: string; caption: string; image_url: string; min_tier: string; published: boolean }>`
        select id, title, caption, image_url, min_tier, published from gallery order by created_at desc limit 30
      `,
      sql<{ id: string; email: string; subject: string; body: string; status: string; created_at: string }>`
        select t.id, u.email, t.subject, t.body, t.status, t.created_at::text as created_at
        from support_tickets t join "user" u on u.id = t.user_id order by t.created_at desc limit 30
      `,
      sql<{ id: string; action: string; entity: string; entity_id: string; detail: string; created_at: string }>`
        select id, action, entity, entity_id, detail, created_at::text as created_at from audit_logs order by created_at desc limit 40
      `,
    ]);
    return { content, announcements, faqs, gallery, tickets, auditRows };
  });

export const adminSaveContent = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { token?: string; key?: string; body?: string }) => ({
    token: clip(input.token, 80, "Unlock"),
    key: clip(input.key, 40, "Page"),
    body: clip(input.body, 8000, "Body"),
  }))
  .handler(async ({ context, data }) => {
    const allowed = new Set(["home_kicker", "home_headline", "home_lede", "about", "terms", "privacy", "refunds", "contact_note"]);
    if (!allowed.has(data.key)) throw new Error("That page cannot be edited.");
    const sql = await step(context as Gate, data.token);
    await sql`update site_content set body = ${data.body}, updated_at = now() where key = ${data.key}`;
    await audit(sql, (context as Gate).userId, "content.save", "site_content", data.key, "");
    return { ok: true };
  });

export const adminSaveAnnouncement = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { token?: string; title?: string; body?: string; audience?: string; published?: boolean }) => ({
    token: clip(input.token, 80, "Unlock"),
    title: clip(input.title, 140, "Title"),
    body: clip(input.body, 4000, "Body"),
    audience: ["public", "bronze", "silver", "gold", "platinum"].includes(input.audience ?? "") ? (input.audience as string) : "public",
    published: Boolean(input.published),
  }))
  .handler(async ({ context, data }) => {
    const sql = await step(context as Gate, data.token);
    await sql`
      insert into announcements (id, title, body, audience, published) values (${await nid()}, ${data.title}, ${data.body}, ${data.audience}, ${data.published})
    `;
    return { ok: true };
  });

export const adminSaveFaq = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { token?: string; question?: string; answer?: string }) => ({
    token: clip(input.token, 80, "Unlock"),
    question: clip(input.question, 200, "Question"),
    answer: clip(input.answer, 2000, "Answer"),
  }))
  .handler(async ({ context, data }) => {
    const sql = await step(context as Gate, data.token);
    await sql`insert into faqs (id, question, answer, sort_order) values (${await nid()}, ${data.question}, ${data.answer}, 50)`;
    return { ok: true };
  });

export const adminSaveGallery = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { token?: string; title?: string; caption?: string; imageUrl?: string; minTier?: string }) => {
    const imageUrl = clip(input.imageUrl, 400, "Image URL");
    if (!/^https:\/\/[^\s]+$/.test(imageUrl)) throw new Error("Use an https image URL you have rights to publish.");
    const minTier = ["public", "bronze", "silver", "gold", "platinum"].includes(input.minTier ?? "") ? (input.minTier as string) : "silver";
    return {
      token: clip(input.token, 80, "Unlock"),
      title: clip(input.title, 120, "Title"),
      caption: optionalText(input.caption, 300),
      imageUrl,
      minTier,
    };
  })
  .handler(async ({ context, data }) => {
    const sql = await step(context as Gate, data.token);
    await sql`
      insert into gallery (id, title, caption, image_url, min_tier, published)
      values (${await nid()}, ${data.title}, ${data.caption}, ${data.imageUrl}, ${data.minTier}, true)
    `;
    await audit(sql, (context as Gate).userId, "gallery.add", "gallery", data.title, data.minTier);
    return { ok: true };
  });

export const adminSetTicket = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { token?: string; id?: string; status?: string }) => ({
    token: clip(input.token, 80, "Unlock"),
    id: clip(input.id, 64, "Ticket"),
    status: input.status === "closed" ? "closed" : "open",
  }))
  .handler(async ({ context, data }) => {
    const sql = await step(context as Gate, data.token);
    await sql`update support_tickets set status = ${data.status} where id = ${data.id}`;
    return { ok: true };
  });

export async function markStripeRefund(paymentIntent: string) {
  const sql = await getSql();
  const rows = await sql<{ payment_id: string; user_id: string }>`
    select c.payment_id, p.user_id
    from card_transactions c
    join payments p on p.id = c.payment_id
    where c.stripe_payment_intent = ${paymentIntent}
  `;
  const row = rows[0];
  if (!row) return;
  await sql`update payments set status = 'refunded', updated_at = now() where id = ${row.payment_id}`;
  await sql`update card_transactions set status = 'refunded', updated_at = now() where payment_id = ${row.payment_id}`;
  await sql`update subscriptions set status = 'cancelled', updated_at = now() where user_id = ${row.user_id} and payment_id = ${row.payment_id}`;
}

export async function activateFromStripeEvent(paymentId: string, amountTotal: number | null, paymentIntent: string | null) {
  const sql = await getSql();
  const payments = await sql<{ amount_usd_cents: number; method: string }>`
    select amount_usd_cents, method from payments where id = ${paymentId}
  `;
  const payment = payments[0];
  if (!payment || payment.method !== "card") throw new Error("Invoice missing.");
  if (amountTotal !== null && amountTotal !== payment.amount_usd_cents) throw new Error("Amount mismatch.");
  await sql`
    update card_transactions set status = 'paid', stripe_payment_intent = ${paymentIntent}, updated_at = now()
    where payment_id = ${paymentId}
  `;
  await activatePayment(sql, paymentId);
}
