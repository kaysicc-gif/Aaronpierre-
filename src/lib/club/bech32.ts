const CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const GENERATORS = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
const BECH32 = 1;
const BECH32M = 0x2bc830a3;

function polymod(values: number[]): number {
  let chk = 1;
  for (const value of values) {
    const top = chk >> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ value;
    for (let i = 0; i < 5; i += 1) {
      if ((top >> i) & 1) chk ^= GENERATORS[i]!;
    }
  }
  return chk;
}

function hrpExpand(hrp: string): number[] {
  const out: number[] = [];
  for (const char of hrp) out.push(char.charCodeAt(0) >> 5);
  out.push(0);
  for (const char of hrp) out.push(char.charCodeAt(0) & 31);
  return out;
}

function convertBits(data: number[], from: number, to: number, pad: boolean): number[] | null {
  let acc = 0;
  let bits = 0;
  const maxv = (1 << to) - 1;
  const out: number[] = [];
  for (const value of data) {
    if (value < 0 || value >> from !== 0) return null;
    acc = (acc << from) | value;
    bits += from;
    while (bits >= to) {
      bits -= to;
      out.push((acc >> bits) & maxv);
    }
  }
  if (pad) {
    if (bits > 0) out.push((acc << (to - bits)) & maxv);
  } else if (bits >= from || ((acc << (to - bits)) & maxv) !== 0) {
    return null;
  }
  return out;
}

/** BIP173 / BIP350 mainnet witness address check. Mixed case and non-charset characters fail. */
export function isValidBtcMainnetAddress(address: string): boolean {
  if (!address || address.length < 14 || address.length > 90) return false;
  const hasLower = address !== address.toUpperCase();
  const hasUpper = address !== address.toLowerCase();
  if (hasLower && hasUpper) return false;
  const addr = address.toLowerCase();
  if (!addr.startsWith("bc1")) return false;
  const sep = addr.lastIndexOf("1");
  if (sep < 1 || sep + 7 > addr.length) return false;
  const hrp = addr.slice(0, sep);
  if (hrp !== "bc") return false;
  const data: number[] = [];
  for (const char of addr.slice(sep + 1)) {
    const value = CHARSET.indexOf(char);
    if (value === -1) return false;
    data.push(value);
  }
  const spec = polymod(hrpExpand(hrp).concat(data));
  const version = data[0];
  if (version === undefined || version > 16) return false;
  const program = convertBits(data.slice(1, -6), 5, 8, false);
  if (!program || program.length < 2 || program.length > 40) return false;
  if (version === 0) {
    if (spec !== BECH32) return false;
    return program.length === 20 || program.length === 32;
  }
  return spec === BECH32M;
}

export function configuredBtcAddress(): string {
  const fromEnv = typeof process !== "undefined" ? process.env.BITCOIN_ADDRESS?.trim() : "";
  // Screenshot of the club deposit address (mainnet bc1q). The typed brief had
  // a mixed-case misread (I/l and fi/fj) that is not a valid bech32 address.
  return fromEnv || "bc1qep92vgm5rlw3a4cczhupl79c8fjhxedxyv99mu";
}
