import { PDFDocument } from "pdf-lib";
import QRCode from "qrcode";
import type { TierId } from "@/lib/club/plans";

const PALETTE: Record<TierId, { wash: string; deep: string; ink: string }> = {
  bronze: { wash: "#f0c891", deep: "#7a4a22", ink: "#2a160c" },
  silver: { wash: "#f4f5f7", deep: "#8b909c", ink: "#171a21" },
  gold: { wash: "#f8e3a4", deep: "#a8842e", ink: "#2a2108" },
  platinum: { wash: "#f7f7f8", deep: "#9aa0ad", ink: "#14161c" },
};

export type CardDraw = {
  tier: TierId;
  tierName: string;
  name: string;
  number: string;
  issued: string;
  expires: string;
  status: string;
  verifyUrl: string;
};

async function drawCard(data: CardDraw): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = 1050;
  canvas.height = 600;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not draw the card.");
  const colors = PALETTE[data.tier];
  const gradient = ctx.createLinearGradient(0, 0, 1050, 600);
  gradient.addColorStop(0, colors.wash);
  gradient.addColorStop(0.55, colors.deep);
  gradient.addColorStop(1, colors.wash);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1050, 600);
  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, 994, 544);
  ctx.fillStyle = colors.ink;
  ctx.font = "600 22px Outfit, sans-serif";
  ctx.fillText("AARON PIERRE FAN CLUB", 56, 86);
  ctx.font = "520 28px Fraunces, serif";
  ctx.fillText(data.tierName.toUpperCase(), 56, 132);
  ctx.font = "520 54px Fraunces, serif";
  ctx.fillText(data.name.slice(0, 28), 56, 280);
  ctx.font = "500 22px Outfit, sans-serif";
  ctx.fillText(data.number, 56, 340);
  ctx.font = "360 20px Outfit, sans-serif";
  ctx.fillText(`Issued ${data.issued}`, 56, 470);
  ctx.fillText(`Expires ${data.expires}`, 56, 506);
  ctx.fillText(data.status.toUpperCase(), 56, 542);
  const qr = await QRCode.toDataURL(data.verifyUrl, { margin: 1, width: 220, color: { dark: "#111111", light: "#ffffff" } });
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("QR code failed."));
    img.src = qr;
  });
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(790, 360, 196, 196);
  ctx.drawImage(img, 798, 368, 180, 180);
  return canvas;
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export async function downloadCardPng(data: CardDraw) {
  const canvas = await drawCard(data);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((file) => (file ? resolve(file) : reject(new Error("PNG export failed."))), "image/png");
  });
  saveBlob(blob, `${data.number}.png`);
}

export async function downloadCardPdf(data: CardDraw) {
  const canvas = await drawCard(data);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((file) => (file ? resolve(file) : reject(new Error("PDF export failed."))), "image/png");
  });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([1050, 600]);
  const image = await pdf.embedPng(bytes);
  page.drawImage(image, { x: 0, y: 0, width: 1050, height: 600 });
  const out = await pdf.save();
  const safe = new Uint8Array(out.byteLength);
  safe.set(out);
  saveBlob(new Blob([safe.buffer], { type: "application/pdf" }), `${data.number}.pdf`);
}
