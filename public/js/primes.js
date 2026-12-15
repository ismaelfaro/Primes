// The data: the first million primes and where each one falls on the generalized Ulam spiral.

export const MAXN = 1000000;          // maximum number of primes
const LIMIT = 15485864;               // the 1,000,000th prime is 15,485,863

/** P[i] is the (i+1)-th prime. */
export const P = new Uint32Array(MAXN);
{
  const composite = new Uint8Array(LIMIT + 1);       // sieve of Eratosthenes over odd numbers only
  for (let i = 3; i * i <= LIMIT; i += 2) if (!composite[i]) for (let j = i * i; j <= LIMIT; j += 2 * i) composite[j] = 1;
  P[0] = 2;
  for (let i = 3, c = 1; i <= LIMIT && c < MAXN; i += 2) if (!composite[i]) P[c++] = i;
}

// Generalized Ulam spiral: straight segments of length 1,1,2,2,3,3,… with a turn between consecutive segments.
// For each prime we store which segment it lies on and its distance from that segment's start.
export const seg = new Uint16Array(MAXN);
export const off = new Uint16Array(MAXN);
export const gap = new Uint8Array(MAXN);              // distance to the previous prime (at most 154 in this range)
{
  let start = 1, k = 0, L = 1;
  for (let i = 0; i < MAXN; i++) {
    const p = P[i];
    while (p > start + L) { start += L; k++; L = (k >> 1) + 1; }
    seg[i] = k; off[i] = p - start;
    gap[i] = i ? p - P[i - 1] : 2;
  }
}

/** Number of spiral segments needed to reach the last prime. */
export const NSEG = seg[MAXN - 1] + 1;
// Reference values for 10,000 primes: angle sensitivity is measured relative to them.
export const SEG10K = seg[9999];
export const P10K = P[9999];
