import { JsonClient } from "./http.js";
import { normaliseSiren } from "./sirene.js";

/** BODACC announcement families, as published (familleavis_lib). */
export const BODACC_FAMILIES = [
  "Créations",
  "Immatriculations",
  "Modifications diverses",
  "Ventes et cessions",
  "Radiations",
  "Procédures collectives",
  "Procédures de conciliation",
  "Procédures de rétablissement professionnel",
  "Dépôts des comptes",
  "Annonces diverses",
] as const;

interface RawRecord {
  id: string;
  dateparution?: string;
  familleavis_lib?: string;
  typeavis_lib?: string;
  commercant?: string;
  ville?: string;
  cp?: string;
  tribunal?: string;
  registre?: string[];
  url_complete?: string;
  jugement?: string | null;
  acte?: string | null;
  modificationsgenerales?: string | null;
  depot?: string | null;
  radiationaurcs?: string | null;
}
interface RawResponse {
  total_count: number;
  results: RawRecord[];
}

export interface Announcement {
  date?: string;
  family?: string;
  type?: string;
  company?: string;
  city?: string;
  court?: string;
  summary?: string;
  url?: string;
}

/** BODACC sub-fields are JSON strings; pull a short, labelled summary out of them. */
const SUMMARY_FIELDS: Array<[string, (v: unknown) => string | undefined]> = [
  ["nature", (v) => (typeof v === "string" ? v : undefined)],
  ["date", (v) => (typeof v === "string" ? `judgment date ${v}` : undefined)],
  ["typeDepot", (v) => (typeof v === "string" ? v : undefined)],
  ["dateCloture", (v) => (typeof v === "string" ? `year end ${v}` : undefined)],
  [
    "creation",
    (v) =>
      v && typeof v === "object" ? ((v as Record<string, unknown>).categorieCreation as string | undefined) : undefined,
  ],
  ["dateImmatriculation", (v) => (typeof v === "string" ? `registered ${v}` : undefined)],
  ["dateCommencementActivite", (v) => (typeof v === "string" ? `activity start ${v}` : undefined)],
  ["radiationPM", (v) => (v === "O" ? "company removed from the register" : undefined)],
  ["radiationPP", (v) => (v === "O" ? "sole trader removed from the register" : undefined)],
  ["descriptif", (v) => (typeof v === "string" ? v : undefined)],
  ["complementJugement", (v) => (typeof v === "string" ? v : undefined)],
];

export function summarise(
  r: Pick<RawRecord, "jugement" | "acte" | "modificationsgenerales" | "depot" | "radiationaurcs">,
): string | undefined {
  const parts: string[] = [];
  for (const field of [r.jugement, r.acte, r.modificationsgenerales, r.depot, r.radiationaurcs]) {
    if (!field) continue;
    let o: Record<string, unknown>;
    try {
      o = JSON.parse(field) as Record<string, unknown>;
    } catch {
      parts.push(String(field));
      continue;
    }
    for (const [key, fmt] of SUMMARY_FIELDS) {
      const s = fmt(o[key]);
      if (s) parts.push(s.trim());
    }
  }
  if (!parts.length) return undefined;
  const text = parts.join(" · ");
  return text.length > 400 ? text.slice(0, 397) + "..." : text;
}

export class BodaccApi {
  constructor(private http: JsonClient) {}

  async forCompany(sirenOrSiret: string, opts: { family?: string; since?: string; limit?: number } = {}) {
    const siren = normaliseSiren(sirenOrSiret);
    if (!siren) throw new Error("Give a 9-digit SIREN or a 14-digit SIRET");
    const where = [`registre like "${siren}"`];
    if (opts.family) where.push(`familleavis_lib = "${opts.family.replace(/"/g, "")}"`);
    if (opts.since) where.push(`dateparution >= date'${opts.since.replace(/[^0-9-]/g, "")}'`);
    const raw = await this.http.get<RawResponse>("/records", {
      where: where.join(" and "),
      order_by: "dateparution desc",
      limit: Math.min(opts.limit ?? 10, 100),
    });
    return {
      total: raw.total_count,
      announcements: raw.results.map<Announcement>((r) => ({
        date: r.dateparution,
        family: r.familleavis_lib,
        type: r.typeavis_lib,
        company: r.commercant,
        city: r.ville,
        court: r.tribunal,
        summary: summarise(r),
        url: r.url_complete,
      })),
    };
  }
}
