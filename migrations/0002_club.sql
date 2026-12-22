create table if not exists profiles (
  user_id text primary key,
  display_name text not null default '',
  avatar_data text,
  suspended boolean not null default false,
  membership_number text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists admins (
  user_id text primary key,
  role text not null default 'owner',
  passphrase_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists admin_stepups (
  token_hash text primary key,
  user_id text not null,
  expires_at timestamptz not null
);
create index if not exists admin_stepups_user_idx on admin_stepups (user_id);

create table if not exists subscriptions (
  user_id text primary key,
  tier text not null,
  status text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  payment_id text,
  updated_at timestamptz not null default now()
);
create index if not exists subscriptions_status_idx on subscriptions (status);

create table if not exists cards (
  id text primary key,
  user_id text not null,
  tier text not null,
  membership_number text not null,
  verify_token text not null unique,
  issued_at timestamptz not null,
  expires_at timestamptz not null,
  status text not null,
  created_at timestamptz not null default now()
);
create index if not exists cards_user_idx on cards (user_id);

create table if not exists payments (
  id text primary key,
  user_id text not null,
  tier text not null,
  method text not null,
  amount_usd_cents integer not null,
  status text not null,
  provider_ref text,
  detail text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payments_user_idx on payments (user_id);
create index if not exists payments_status_idx on payments (status);

create table if not exists bitcoin_transactions (
  id text primary key,
  payment_id text not null unique,
  txid text unique,
  address text not null,
  expected_sats bigint not null,
  received_sats bigint,
  confirmations integer not null default 0,
  status text not null,
  btc_usd text,
  updated_at timestamptz not null default now()
);

create table if not exists card_transactions (
  id text primary key,
  payment_id text not null unique,
  stripe_session_id text unique,
  stripe_payment_intent text,
  status text not null,
  amount_cents integer not null,
  updated_at timestamptz not null default now()
);

create table if not exists gift_card_redemptions (
  id text primary key,
  user_id text not null,
  payment_id text,
  status text not null,
  note text not null,
  created_at timestamptz not null default now()
);

create table if not exists meetings (
  id text primary key,
  user_id text not null,
  status text not null,
  windows text not null,
  member_note text not null default '',
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists meetings_user_idx on meetings (user_id);

create table if not exists notifications (
  id text primary key,
  user_id text not null,
  title text not null,
  body text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on notifications (user_id, created_at desc);

create table if not exists audit_logs (
  id text primary key,
  actor_id text not null,
  action text not null,
  entity text not null,
  entity_id text not null default '',
  detail text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_created_idx on audit_logs (created_at desc);

create table if not exists site_content (
  key text primary key,
  title text not null,
  body text not null,
  updated_at timestamptz not null default now()
);

create table if not exists announcements (
  id text primary key,
  title text not null,
  body text not null,
  audience text not null default 'public',
  published boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists faqs (
  id text primary key,
  question text not null,
  answer text not null,
  sort_order integer not null default 0
);

create table if not exists gallery (
  id text primary key,
  title text not null,
  caption text not null default '',
  image_url text not null,
  min_tier text not null default 'silver',
  published boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists support_tickets (
  id text primary key,
  user_id text not null,
  subject text not null,
  body text not null,
  status text not null default 'open',
  created_at timestamptz not null default now()
);
create index if not exists support_tickets_user_idx on support_tickets (user_id);

insert into site_content (key, title, body) values
  ('home_kicker', 'Home kicker', 'Membership club'),
  ('home_headline', 'Home headline', 'Aaron Pierre'),
  ('home_lede', 'Home lede', 'A year-long membership for people who follow the work — cards, announcements, and a private member desk. Payments clear only after the Bitcoin network or the card processor confirms them.'),
  ('about', 'About', 'Aaron Pierre is a British actor whose screen work includes The Underground Railroad, Brother, Rebel Ridge, and the voice of Mufasa in Mufasa: The Lion King. He plays John Stewart in the DC series Lanterns.

This site is a fan membership club. No authorization letter was supplied with this build, so the club does not claim to be an official endorsement, studio store, or personal website of Aaron Pierre. Administrators can replace this page when they have approved copy.'),
  ('terms', 'Terms', 'Membership is a 12-month digital subscription sold at the price listed on the tier. A purchase does not transfer any rights in Aaron Pierre''s name, image, or films.

Access starts only after a payment is verified. Bitcoin payments need a confirmed mainnet transaction to the invoice address for at least the invoiced amount, and the transaction must not predate the invoice. Card payments clear only when Stripe reports the checkout as paid. Apple gift cards are not accepted.

Platinum includes the ability to request an in-person meeting. A request is not a booking. It becomes a recorded arrangement only when an administrator writes a confirmation. The club will not invent meeting confirmations.

Accounts may be suspended for abuse, chargebacks, or payment disputes. You are responsible for the accuracy of the name printed on your card.'),
  ('privacy', 'Privacy', 'The club stores your account name, email, membership status, payment references, and optional profile photo so it can run memberships. Card numbers are handled by Stripe when card checkout is enabled — they are not stored here. Bitcoin transaction IDs are stored to prevent a payment from being used twice. Apple gift-card numbers and PINs are not collected.

Administrators can see member records. Public card verification shows the name, tier, number, and status encoded in the QR code — not your email. Password hashes are stored by the sign-in service. Do not send secrets through the support form.'),
  ('refunds', 'Refund policy', 'Unverified and failed payments never activate a membership.

Card payments can be refunded through Stripe when a secret key is configured and a payment intent exists. The membership is revoked when Stripe accepts the refund.

Bitcoin transfers cannot be reversed on the network by this site. If a refund is approved, an administrator records that a separate outbound payment was sent. Marking a Bitcoin refund as sent does not move coins by itself.

Meeting requests that have already been confirmed are reviewed individually before any refund.

Apple gift cards are not a payment method, so there is nothing to redeem or refund.'),
  ('contact_note', 'Contact note', 'Sign in and send a note from this page. The club stores it for administrators. Email delivery runs only when a mail provider key is configured on the server.')
on conflict (key) do nothing;

insert into faqs (id, question, answer, sort_order) values
  ('pay-when', 'When does a membership start?', 'After verification. A Bitcoin payment must be confirmed on mainnet to the invoice address. A card payment must be reported paid by Stripe. Opening the success page is not enough.', 1),
  ('gift', 'Can I pay with an Apple gift card?', 'No. Apple does not offer a merchant API for App Store gift cards, and this club will not ask for a code or PIN.', 2),
  ('meeting', 'Does Platinum book a meeting automatically?', 'No. Platinum members can file a request with preferred dates. An administrator confirms it only when a real arrangement exists.', 3),
  ('card', 'What is on the digital card?', 'Your name, tier, membership number, issue date, expiration, status, and a QR code that opens a public verification page.', 4),
  ('official', 'Is this an official fan club?', 'Not on the strength of this build. No authorization document was provided, so the site does not present itself as endorsed by Aaron Pierre or a studio.', 5)
on conflict (id) do nothing;
