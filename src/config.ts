/** Runtime settings. Every value can be overridden by an environment variable. */
export interface Config {
  sireneBaseUrl: string;
  bodaccBaseUrl: string;
  userAgent: string;
  timeoutMs: number;
  /** Max requests per second to each API (the Recherche d'entreprises API allows 7). */
  maxPerSecond: number;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    sireneBaseUrl: env.FR_SIRENE_BASE_URL ?? "https://recherche-entreprises.api.gouv.fr",
    bodaccBaseUrl:
      env.FR_BODACC_BASE_URL ??
      "https://bodacc-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/annonces-commerciales",
    userAgent: env.FR_USER_AGENT ?? "mcp-france-entreprises/0.1 (+https://github.com/sdk-e/mcp-france-entreprises)",
    timeoutMs: Number(env.FR_TIMEOUT_MS ?? 15000),
    maxPerSecond: Number(env.FR_MAX_PER_SECOND ?? 5),
  };
}
