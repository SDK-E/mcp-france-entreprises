import type { Config } from "./config.js";

export class ApiError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

type FetchFn = typeof fetch;

/** Small JSON client: timeout, a per-client rate limit, and one retry on 429/503. */
export class JsonClient {
  private stamps: number[] = [];

  constructor(
    private baseUrl: string,
    private cfg: Pick<Config, "userAgent" | "timeoutMs" | "maxPerSecond">,
    private fetchFn: FetchFn = fetch,
    private sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  ) {}

  private async throttle(): Promise<void> {
    const now = Date.now();
    this.stamps = this.stamps.filter((t) => now - t < 1000);
    if (this.stamps.length >= this.cfg.maxPerSecond) {
      await this.sleep(1000 - (now - this.stamps[0]));
    }
    this.stamps.push(Date.now());
  }

  async get<T>(path: string, params: Record<string, string | number | boolean | undefined>): Promise<T> {
    const url = new URL(this.baseUrl.replace(/\/$/, "") + path);
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      await this.throttle();
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), this.cfg.timeoutMs);
      let res: Response;
      try {
        res = await this.fetchFn(url, {
          headers: { accept: "application/json", "user-agent": this.cfg.userAgent },
          signal: ctrl.signal,
        });
      } catch (e) {
        throw new ApiError(`Request to ${url.host} failed: ${(e as Error).message}`);
      } finally {
        clearTimeout(timer);
      }
      if ((res.status === 429 || res.status === 503) && attempt === 0) {
        const wait = Number(res.headers.get("retry-after") ?? 1) * 1000;
        await this.sleep(Math.min(wait, 5000));
        continue;
      }
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new ApiError(`${url.host} answered ${res.status}: ${body.slice(0, 200)}`, res.status);
      }
      return (await res.json()) as T;
    }
    throw new ApiError(`${url.host} is rate limiting; try again in a few seconds`, 429);
  }
}
