import { createRequire } from "node:module";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { loadConfig, type Config } from "./config.js";
import { JsonClient, type FetchFn } from "./http.js";
import { SireneApi, HEADCOUNT_BANDS } from "./sirene.js";
import { BodaccApi, BODACC_FAMILIES } from "./bodacc.js";

/** Every tool only reads public registers: same hints, plus the title directories show. */
const lookupAnnotations = (title: string) => ({ title, readOnlyHint: true, openWorldHint: true }) as const;

const { version: VERSION } = createRequire(import.meta.url)("../package.json") as { version: string };

function ok(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}
function fail(e: unknown) {
  return { isError: true, content: [{ type: "text" as const, text: (e as Error).message ?? String(e) }] };
}

export interface Deps {
  sirene: SireneApi;
  bodacc: BodaccApi;
}

export function makeDeps(cfg: Config = loadConfig(), fetchFn?: FetchFn): Deps {
  return {
    sirene: new SireneApi(new JsonClient(cfg.sireneBaseUrl, cfg, fetchFn)),
    bodacc: new BodaccApi(new JsonClient(cfg.bodaccBaseUrl, cfg, fetchFn)),
  };
}

const page = z.number().int().min(1).optional().describe("Page number, from 1");
const perPage = z.number().int().min(1).max(25).optional().describe("Results per page, 1-25 (default 10)");
const naf = z.string().optional().describe("NAF/APE code, e.g. 62.01Z. Several codes separated by commas");

export function createServer(deps: Deps = makeDeps()): McpServer {
  const server = new McpServer({ name: "mcp-france-entreprises", version: VERSION });

  server.registerTool(
    "search_companies",
    {
      title: "Search French companies",
      description:
        "Search the official French company register (Recherche d'entreprises API, data from Insee Sirene and the RNE). " +
        "Search by name, address or director, and filter by activity (NAF), place, size, legal form, status or revenue. " +
        "Returns SIREN, name, status, head office, NAF code, headcount band and latest filed finances.",
      inputSchema: {
        q: z.string().optional().describe("Free text: company name, address, director name, or a SIREN/SIRET"),
        activite_principale: naf,
        section_activite_principale: z
          .string()
          .optional()
          .describe("NAF section letter(s), e.g. J for information and communication"),
        categorie_entreprise: z
          .enum(["PME", "ETI", "GE"])
          .optional()
          .describe("Insee size category: PME (SME), ETI (mid-cap), GE (large)"),
        code_postal: z.string().optional().describe("5-digit postcode(s), comma separated"),
        departement: z.string().optional().describe("Département code(s), e.g. 75 or 2A, comma separated"),
        region: z.string().optional().describe("Insee region code(s), e.g. 11 for Île-de-France"),
        tranche_effectif_salarie: z
          .string()
          .optional()
          .describe(
            "Headcount band code(s), comma separated: " +
              Object.entries(HEADCOUNT_BANDS)
                .map(([k, v]) => `${k}=${v}`)
                .join(", "),
          ),
        nature_juridique: z.string().optional().describe("Insee legal category code(s), e.g. 5710 for SAS"),
        etat_administratif: z.enum(["A", "C"]).optional().describe("A = active, C = closed"),
        est_entrepreneur_individuel: z
          .boolean()
          .optional()
          .describe("Only sole traders (true) or exclude them (false)"),
        ca_min: z.number().int().optional().describe("Minimum revenue in euros (latest filed accounts)"),
        ca_max: z.number().int().optional().describe("Maximum revenue in euros"),
        page,
        per_page: perPage,
      },
      annotations: lookupAnnotations("Search French companies"),
    },
    async (args) => {
      try {
        return ok(await deps.sirene.search(args));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "get_company",
    {
      title: "Get one French company",
      description:
        "Full record of one company by SIREN (9 digits) or SIRET (14 digits): status, head office, activity, headcount, finances, labels and directors.",
      inputSchema: { siren: z.string().describe("SIREN or SIRET; spaces are ignored") },
      annotations: lookupAnnotations("Get one French company"),
    },
    async ({ siren }) => {
      try {
        const c = await deps.sirene.get(siren);
        return c ? ok(c) : fail(new Error(`No company found for ${siren} (it may be closed to publication)`));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "companies_near",
    {
      title: "Find companies near a point",
      description:
        "Companies with an establishment within a radius (max 50 km) of a GPS point, optionally filtered by NAF code or section.",
      inputSchema: {
        lat: z.number().min(-90).max(90).describe("Latitude"),
        long: z.number().min(-180).max(180).describe("Longitude"),
        radius: z.number().positive().max(50).describe("Radius in km, at most 50"),
        activite_principale: naf,
        section_activite_principale: z.string().optional().describe("NAF section letter(s)"),
        page,
        per_page: perPage,
      },
      annotations: lookupAnnotations("Find companies near a point"),
    },
    async (args) => {
      try {
        return ok(await deps.sirene.near(args));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "company_announcements",
    {
      title: "BODACC announcements for a company",
      description:
        "Legal announcements published in the BODACC for a company, newest first: creation, changes, sales, accounts filed, " +
        "insolvency proceedings and removal from the register. Useful for due diligence and prospect research.",
      inputSchema: {
        siren: z.string().describe("SIREN or SIRET"),
        family: z.enum(BODACC_FAMILIES).optional().describe("Only this announcement family"),
        since: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .describe("Only announcements published on or after this date (YYYY-MM-DD)"),
        limit: z.number().int().min(1).max(100).optional().describe("How many, 1-100 (default 10)"),
      },
      annotations: lookupAnnotations("BODACC announcements for a company"),
    },
    async ({ siren, ...opts }) => {
      try {
        return ok(await deps.bodacc.forCompany(siren, opts));
      } catch (e) {
        return fail(e);
      }
    },
  );

  return server;
}
