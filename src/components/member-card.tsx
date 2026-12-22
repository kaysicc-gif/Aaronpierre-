import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { downloadCardPdf, downloadCardPng, type CardDraw } from "@/lib/club/card-art";
import { tierById, type TierId } from "@/lib/club/plans";
import { errText } from "@/components/shell";

export function MemberCard({
  draw,
}: {
  draw: CardDraw;
}) {
  const [qr, setQr] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState<"png" | "pdf" | null>(null);
  useEffect(() => {
    QRCode.toDataURL(draw.verifyUrl, { margin: 1, width: 180, color: { dark: "#111111", light: "#ffffff" } })
      .then(setQr)
      .catch(() => setQr(""));
  }, [draw.verifyUrl]);
  const plan = tierById(draw.tier);

  async function run(kind: "png" | "pdf") {
    setBusy(kind);
    setMsg("");
    try {
      if (kind === "png") await downloadCardPng(draw);
      else await downloadCardPdf(draw);
    } catch (error) {
      setMsg(errText(error));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-4">
      <article className={`mcard mcard-${draw.tier}`} aria-label={`${plan?.name ?? draw.tier} membership card`}>
        <div className="relative z-10 flex h-full flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <p className="text-[0.68rem] tracking-[0.18em] uppercase">Aaron Pierre Fan Club</p>
            <p className="text-right text-sm font-medium">{draw.tierName}</p>
          </div>
          <div>
            <p className="font-display text-3xl leading-none sm:text-4xl">{draw.name}</p>
            <p className="mt-2 font-mono text-sm tracking-wider">{draw.number}</p>
          </div>
          <div className="flex items-end justify-between gap-3 text-xs sm:text-sm">
            <div>
              <p>Issued {draw.issued}</p>
              <p>Expires {draw.expires}</p>
              <p className="mt-1 tracking-[0.16em] uppercase">{draw.status}</p>
            </div>
            {qr ? <img src={qr} alt="Card verification QR code" className="h-16 w-16 rounded bg-fg p-1 sm:h-20 sm:w-20" /> : null}
          </div>
        </div>
      </article>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-gold" disabled={busy !== null} onClick={() => run("png")}>
          {busy === "png" ? "Preparing…" : "Download PNG"}
        </button>
        <button type="button" className="btn btn-line" disabled={busy !== null} onClick={() => run("pdf")}>
          {busy === "pdf" ? "Preparing…" : "Download PDF"}
        </button>
      </div>
      {msg ? <p className="text-sm text-danger">{msg}</p> : null}
    </div>
  );
}

export function isTier(value: string): value is TierId {
  return value === "bronze" || value === "silver" || value === "gold" || value === "platinum";
}
