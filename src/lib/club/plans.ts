export const TIERS = [
  {
    id: "bronze",
    name: "Bronze",
    priceCents: 5000,
    priceLabel: "$50",
    kicker: "Tier 1",
    summary: "A year of club access and a bronze membership card.",
    benefits: [
      "Personalized Bronze digital membership card",
      "Exclusive club announcements",
      "Member newsletter",
      "Fan community access",
      "Member dashboard",
    ],
  },
  {
    id: "silver",
    name: "Silver",
    priceCents: 14000,
    priceLabel: "$140",
    kicker: "Tier 2",
    summary: "Everything in Bronze, plus licensed photographs and earlier updates.",
    benefits: [
      "All Bronze benefits",
      "Personalized Silver membership card",
      "Exclusive licensed photographs",
      "Premium fan updates",
      "Priority announcements",
      "Exclusive member content",
    ],
  },
  {
    id: "gold",
    name: "Gold VIP",
    priceCents: 27000,
    priceLabel: "$270",
    kicker: "Tier 3",
    summary: "VIP recognition, priority support, and the gold card.",
    benefits: [
      "All Silver benefits",
      "Personalized Gold VIP card",
      "Premium exclusive content",
      "VIP announcements",
      "Priority support",
      "Priority consideration for authorized events",
      "Special VIP recognition",
    ],
  },
  {
    id: "platinum",
    name: "Platinum Elite",
    priceCents: 30000,
    priceLabel: "$300",
    kicker: "Tier 4",
    summary: "The highest tier, including a request for an in-person meeting.",
    benefits: [
      "All Gold VIP benefits",
      "Personalized Platinum Elite membership card",
      "Highest membership status",
      "Exclusive premium content",
      "Priority access to authorized events",
      "Premium recognition",
      "Request a one-on-one in-person meeting",
    ],
  },
] as const;

export type TierId = (typeof TIERS)[number]["id"];

export const TIER_IDS: TierId[] = TIERS.map((t) => t.id);

export function isTierId(value: string): value is TierId {
  return (TIER_IDS as string[]).includes(value);
}

export function tierById(id: string) {
  return TIERS.find((t) => t.id === id) ?? null;
}

export function tierRank(id: string): number {
  const index = TIERS.findIndex((t) => t.id === id);
  return index < 0 ? 0 : index + 1;
}

export const TERM_MS = 365 * 24 * 60 * 60 * 1000;

/** Next expiry. Same-tier renewal stacks a year on the current end. A new term or upgrade keeps leftover days and is at least one year from now. */
export function nextExpiry(opts: {
  now: number;
  currentTier: string | null;
  currentEndsAt: number | null;
  nextTier: string;
}): number {
  const { now, currentTier, currentEndsAt, nextTier } = opts;
  const stillActive = currentEndsAt !== null && currentEndsAt > now;
  if (stillActive && currentTier === nextTier) return currentEndsAt + TERM_MS;
  const floor = now + TERM_MS;
  if (currentEndsAt !== null && currentEndsAt > floor) return currentEndsAt;
  return floor;
}

export function safeNextPath(value: unknown, fallback = "/dashboard"): string {
  if (typeof value !== "string") return fallback;
  if (!/^\/[a-zA-Z0-9/_-]*$/.test(value)) return fallback;
  return value || fallback;
}

const GIFT_KEYS = new Set([
  "code",
  "pin",
  "giftcard",
  "gift_card",
  "gift_card_code",
  "giftcardcode",
  "pan",
  "card_number",
  "redemption_code",
]);

/** Reject any payload that tries to hand the server a gift-card secret. */
export function rejectGiftSecrets(input: unknown): void {
  if (!input || typeof input !== "object") return;
  for (const key of Object.keys(input as Record<string, unknown>)) {
    if (GIFT_KEYS.has(key.toLowerCase().replace(/[\s-]/g, "_"))) {
      throw new Error(
        "Do not send gift-card numbers or PINs. This club cannot redeem Apple gift cards.",
      );
    }
  }
}
