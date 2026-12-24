// sha256 of a short text, as eight 32-bit words. Written out so that the same file runs in a browser.
const K256 = (() => { const k = [], p = []; for (let n = 2; k.length < 64; n++) if (p.every((q) => n % q)) { p.push(n); k.push((Math.cbrt(n) % 1 * 4294967296) | 0); } return k; })();
const H256 = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
export function sha256(text) {
  const m = new TextEncoder().encode(text), n = (m.length + 9 + 63 >> 6) << 6, b = new Uint8Array(n), v = new DataView(b.buffer), h = Int32Array.from(H256), w = new Int32Array(64);
  b.set(m); b[m.length] = 128; v.setUint32(n - 4, m.length * 8);
  const r = (x, k) => x >>> k | x << 32 - k;
  for (let o = 0; o < n; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = v.getInt32(o + i * 4);
    for (let i = 16; i < 64; i++) w[i] = w[i - 16] + w[i - 7] + (r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ w[i - 15] >>> 3) + (r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ w[i - 2] >>> 10) | 0;
    let [A, B, C, D, E, F, G, H] = h;
    for (let i = 0; i < 64; i++) {
      const s = H + (r(E, 6) ^ r(E, 11) ^ r(E, 25)) + (E & F ^ ~E & G) + K256[i] + w[i] | 0, t = (r(A, 2) ^ r(A, 13) ^ r(A, 22)) + (A & B ^ A & C ^ B & C) | 0;
      H = G; G = F; F = E; E = D + s | 0; D = C; C = B; B = A; A = s + t | 0;
    }
    [A, B, C, D, E, F, G, H].forEach((x, i) => { h[i] = h[i] + x | 0; });
  }
  return h;
}
