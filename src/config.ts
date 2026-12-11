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
  MCP_TRANSPORT: z.enum(["stdio", "http"]).default("stdio"),
  MCP_HTTP_HOST: z.string().min(1).default("127.0.0.1"),
  MCP_HTTP_PORT: z.coerce.number().int().min(0).max(65535).default(3000),
  /** Comma-separated host names the HTTP server answers to (DNS rebinding protection). */
  MCP_ALLOWED_HOSTS: z.string().optional(),
});

/** Runtime settings. Every value can be overridden by an environment variable. */
export interface Config {
  sireneBaseUrl: string;
  bodaccBaseUrl: string;
  userAgent: string;
  timeoutMs: number;
  /** Max requests per second to each API. */
  maxPerSecond: number;
  /** stdio for local clients, http for a hosted Streamable HTTP server. */
  transport: "stdio" | "http";
  httpHost: string;
  httpPort: number;
  /** Host names the HTTP server accepts; unset means localhost only when bound to localhost. */
  allowedHosts?: string[];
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
    transport: e.MCP_TRANSPORT,
    httpHost: e.MCP_HTTP_HOST,
    httpPort: e.MCP_HTTP_PORT,
    allowedHosts: e.MCP_ALLOWED_HOSTS?.split(",")
      .map((h) => h.trim())
      .filter(Boolean),
  };
}
