export type ChainTx = {
  txid?: string;
  status?: { confirmed?: boolean; block_height?: number; block_time?: number };
  vout?: { scriptpubkey_address?: string; value?: number }[];
};

export type ChainAssessment = {
  ok: boolean;
  reason: string;
  receivedSats: number;
  confirmed: boolean;
  blockHeight: number | null;
  blockTime: number | null;
};

export function assessBitcoinPayment(opts: {
  tx: ChainTx;
  txid: string;
  address: string;
  expectedSats: number;
  invoiceCreatedAtMs: number;
}): ChainAssessment {
  const txid = opts.txid.toLowerCase();
  const seen = (opts.tx.txid ?? "").toLowerCase();
  const receivedSats = (opts.tx.vout ?? [])
    .filter((output) => output.scriptpubkey_address === opts.address)
    .reduce((sum, output) => sum + (Number(output.value) || 0), 0);
  const confirmed = Boolean(opts.tx.status?.confirmed);
  const blockHeight = opts.tx.status?.block_height ?? null;
  const blockTime = opts.tx.status?.block_time ?? null;
  const base = { receivedSats, confirmed, blockHeight, blockTime };
  if (!/^[a-f0-9]{64}$/.test(txid)) return { ok: false, reason: "invalid_txid", ...base };
  if (seen && seen !== txid) return { ok: false, reason: "txid_mismatch", ...base };
  if (blockTime && blockTime * 1000 + 120_000 < opts.invoiceCreatedAtMs) {
    return { ok: false, reason: "transaction_predates_invoice", ...base };
  }
  if (receivedSats < opts.expectedSats) return { ok: false, reason: "underpaid_or_wrong_address", ...base };
  if (!confirmed) return { ok: false, reason: "unconfirmed", ...base };
  return { ok: true, reason: "confirmed", ...base };
}

export function confirmationsAt(blockHeight: number | null, tipHeight: number | null): number {
  if (!blockHeight || !tipHeight || tipHeight < blockHeight) return 0;
  return tipHeight - blockHeight + 1;
}

export function usdToSats(usd: number, btcUsd: number): number {
  if (!Number.isFinite(usd) || !Number.isFinite(btcUsd) || btcUsd <= 0 || usd <= 0) {
    throw new Error("Bitcoin price is unavailable.");
  }
  return Math.ceil((usd / btcUsd) * 1e8);
}
