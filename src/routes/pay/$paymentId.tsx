import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import QRCode from "qrcode";
import { RequireUser } from "@/components/guard";
import { Shell, errText } from "@/components/shell";
import { getInvoice, refreshBitcoin, submitBitcoinTx } from "@/lib/club/rpc";

export const Route = createFileRoute("/pay/$paymentId")({ component: PayPage });

function PayPage() {
  return (
    <Shell>
      <RequireUser>
        <Pay />
      </RequireUser>
    </Shell>
  );
}

function Pay() {
  const { paymentId } = Route.useParams();
  const [invoice, setInvoice] = useState<Awaited<ReturnType<typeof getInvoice>> | null>(null);
  const [qr, setQr] = useState("");
  const [txid, setTxid] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const next = await getInvoice({ data: paymentId });
    setInvoice(next);
    if (next.bitcoin && next.btc) {
      const uri = `bitcoin:${next.bitcoin.address}?amount=${next.btc}&label=Aaron%20Pierre%20Fan%20Club`;
      setQr(await QRCode.toDataURL(uri, { margin: 1, width: 280, color: { dark: "#111111", light: "#ffffff" } }));
    }
  }

  useEffect(() => {
    load().catch((caught) => setError(errText(caught)));
  }, [paymentId]);

  async function copyAddress() {
    if (!invoice?.bitcoin) return;
    await navigator.clipboard.writeText(invoice.bitcoin.address);
    setMsg("Address copied.");
  }

  async function submit() {
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const result = await submitBitcoinTx({ data: { paymentId, txid } });
      setMsg(
        result.status === "verified"
          ? "Confirmed. Your membership is active."
          : `Not activated yet (${"reason" in result ? result.reason : result.status}). Nothing was marked paid.`,
      );
      await load();
    } catch (caught) {
      setError(errText(caught));
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    setBusy(true);
    setError("");
    try {
      const result = await refreshBitcoin({ data: paymentId });
      setMsg(result.status === "verified" ? "Confirmed. Membership is active." : `Still ${result.status}.`);
      await load();
    } catch (caught) {
      setError(errText(caught));
    } finally {
      setBusy(false);
    }
  }

  const payment = invoice?.payment;
  const bitcoin = invoice?.bitcoin;

  return (
    <div className="wrap grid max-w-3xl gap-6 py-14">
      <div>
        <p className="kicker">Payment verification</p>
        <h1 className="mt-3 text-5xl">{payment ? payment.status.replaceAll("_", " ") : "Invoice"}</h1>
      </div>
      {!invoice ? <p className="text-muted">Loading invoice…</p> : null}
      {payment && payment.method !== "bitcoin" ? (
        <p className="text-muted">This invoice is a {payment.method} payment with status {payment.status}. {payment.detail}</p>
      ) : null}
      {bitcoin ? (
        <div className="panel grid gap-4 p-5">
          <p className="text-sm text-muted">Send exactly this amount of BTC on Bitcoin mainnet. Miner fees are extra and must not be taken from this amount. A different coin or network cannot be recovered by the club.</p>
          <p className="font-display text-4xl tabular-nums">{invoice?.btc} BTC</p>
          <p className="text-sm text-muted">{Number(bitcoin.expected_sats).toLocaleString()} sats · rate locked near ${bitcoin.btc_usd} / BTC · invoice ${payment ? payment.amount_usd_cents / 100 : ""}</p>
          {qr ? <img src={qr} alt="Bitcoin payment QR code" className="w-56 rounded bg-fg p-3" /> : null}
          <p className="break-all font-mono text-sm">{bitcoin.address}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-line" onClick={copyAddress}>Copy address</button>
            <a className="btn btn-line" href={`https://mempool.space/address/${bitcoin.address}`} target="_blank" rel="noreferrer">View address</a>
          </div>
          <label className="grid gap-1 text-sm">
            Transaction ID
            <input className="field font-mono" value={txid} onChange={(e) => setTxid(e.target.value.trim())} placeholder="64 hex characters" spellCheck={false} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-gold" disabled={busy} onClick={submit}>Submit transaction</button>
            <button type="button" className="btn btn-line" disabled={busy || !bitcoin.txid} onClick={refresh}>Check confirmations</button>
          </div>
          <p className="text-sm text-muted">
            On file: {bitcoin.txid || "no transaction yet"} · received {bitcoin.received_sats ?? 0} sats · {bitcoin.confirmations} confirmation{bitcoin.confirmations === 1 ? "" : "s"} · {bitcoin.status}
          </p>
          {bitcoin.txid ? (
            <a className="text-sm text-gold" href={`https://mempool.space/tx/${bitcoin.txid}`} target="_blank" rel="noreferrer">Open the transaction</a>
          ) : null}
        </div>
      ) : null}
      {msg ? <p className="text-ok">{msg}</p> : null}
      {error ? <p className="text-danger">{error}</p> : null}
      {payment?.status === "verified" ? (
        <Link to="/dashboard" className="btn btn-gold w-fit">Open member desk</Link>
      ) : null}
    </div>
  );
}
