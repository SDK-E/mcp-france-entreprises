import { z } from "zod";

const envSchema = z.object({
  FR_SIRENE_BASE_URL: z.url().default("https://recherche-entreprises.api.gouv.fr"),
  FR_BODACC_BASE_URL: z
    .url()
    .default("https://bodacc-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/annonces-commerciales"),
  FR_USER_AGENT: z.string().min(1).default("mcp-france-entreprises (+https://github.com/SDK-E/mcp-france-entreprises)"),
  FR_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
  /** The Recherche d'entreprises API allows 7 requests per second. */
  FR_MAX_PER_SECOND: z.coerce.number().int().min(1).max(7).default(5),
});

/** Runtime settings. Every value can be overridden by an environment variable. */
export interface Config {
  sireneBaseUrl: string;
  bodaccBaseUrl: string;
  userAgent: string;
  timeoutMs: number;
  /** Max requests per second to each API. */
  maxPerSecond: number;
}

/** Reads the settings from the environment; throws a readable error on an invalid value. */
export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid settings: ${z.prettifyError(parsed.error)}`);
  }
  const e = parsed.data;
  return {
    sireneBaseUrl: e.FR_SIRENE_BASE_URL,
    bodaccBaseUrl: e.FR_BODACC_BASE_URL,
    userAgent: e.FR_USER_AGENT,
    timeoutMs: e.FR_TIMEOUT_MS,
    maxPerSecond: e.FR_MAX_PER_SECOND,
  };
}
