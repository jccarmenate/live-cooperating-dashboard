export const LIMITS = {
  maxDocBytes: 1024 * 1024,
  /** A full board is editable again once a save measures this or less; the gap stops it flapping. */
  resumeDocBytes: 900 * 1024,
  /** Cloudflare's per-row BLOB limit leaves headroom below this before the INSERT itself would throw. */
  maxRowBytes: 1_900_000,
  /**
   * Everything done offline comes back as one message, and a client whose message is refused can
   * only throw that work away. So this is the most a board just under `maxDocBytes` can take and
   * still fit its row.
   */
  maxMessageBytes: 800 * 1024,
  /** A larger message spends one more rate token for each of these it fills. */
  bytesPerToken: 256 * 1024,
  maxAwarenessBytes: 8 * 1024,
  /** Per connection: a normal client controls exactly one awareness client id (occasionally two, briefly, across a reconnect). */
  maxAwarenessIds: 2,
  /**
   * A presence state kept on a connection so it survives hibernation. Two of them, at two bytes
   * a character, fit a 16,384-byte WebSocket attachment next to the request URL.
   */
  maxStoredStateChars: 3000,
  /** The request URL is kept in the connection's attachment, so its length is bounded too. */
  maxUrlChars: 2048,
  maxConnections: 25,
  ratePerSecond: 60,
  burst: 120,
} as const;

export class TokenBucket {
  #tokens: number;
  #last: number;

  constructor(
    private readonly rate: number,
    private readonly burst: number,
    now: number = Date.now(),
  ) {
    this.#tokens = burst;
    this.#last = now;
  }

  take(now: number = Date.now(), cost = 1): boolean {
    this.#tokens = Math.min(this.burst, this.#tokens + ((now - this.#last) / 1000) * this.rate);
    this.#last = now;
    if (this.#tokens < cost) return false;
    this.#tokens -= cost;
    return true;
  }
}

const utf8 = new TextEncoder();

export function messageBytes(m: string | ArrayBuffer | ArrayBufferView): number {
  return typeof m === 'string' ? utf8.encode(m).byteLength : m.byteLength;
}
