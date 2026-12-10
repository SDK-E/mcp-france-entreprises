import { JsonClient } from "./http.js";

/** Insee headcount bands used by the API (tranche_effectif_salarie). */
export const HEADCOUNT_BANDS: Record<string, string> = {
  NN: "not an employer",
  "00": "0 employees",
  "01": "1-2",
  "02": "3-5",
  "03": "6-9",
  "11": "10-19",
  "12": "20-49",
  "21": "50-99",
  "22": "100-199",
  "31": "200-249",
  "32": "250-499",
  "41": "500-999",
  "42": "1,000-1,999",
  "51": "2,000-4,999",
  "52": "5,000-9,999",
  "53": "10,000+",
};

export interface SearchFilters {
  q?: string;
  activite_principale?: string;
  section_activite_principale?: string;
  categorie_entreprise?: "PME" | "ETI" | "GE";
  code_postal?: string;
  departement?: string;
  region?: string;
  tranche_effectif_salarie?: string;
  nature_juridique?: string;
  etat_administratif?: "A" | "C";
  est_entrepreneur_individuel?: boolean;
  ca_min?: number;
  ca_max?: number;
  page?: number;
  per_page?: number;
}

interface RawSiege {
  siret?: string;
  adresse?: string;
  code_postal?: string;
  libelle_commune?: string;
  latitude?: string;
  longitude?: string;
  activite_principale?: string;
}
interface RawDirigeant {
  nom?: string;
  prenoms?: string;
  qualite?: string;
  type_dirigeant?: string;
  denomination?: string;
}
export interface RawCompany {
  siren: string;
  nom_complet?: string;
  sigle?: string | null;
  siege?: RawSiege;
  activite_principale?: string;
  section_activite_principale?: string;
  categorie_entreprise?: string | null;
  date_creation?: string;
  date_fermeture?: string | null;
  etat_administratif?: string;
  nature_juridique?: string;
  tranche_effectif_salarie?: string | null;
  annee_tranche_effectif_salarie?: string | null;
  nombre_etablissements_ouverts?: number;
  dirigeants?: RawDirigeant[];
  finances?: Record<string, { ca?: number | null; resultat_net?: number | null }> | null;
  complements?: Record<string, unknown>;
  tva?: string | null;
}
export interface RawSearch {
  results: RawCompany[];
  total_results: number;
  page: number;
  per_page: number;
  total_pages: number;
}

export interface Company {
  siren: string;
  name: string;
  status: "active" | "closed" | "unknown";
  created?: string;
  closed?: string;
  naf?: string;
  category?: string;
  headcount?: string;
  legal_form_code?: string;
  open_establishments?: number;
  head_office?: { siret?: string; address?: string; postcode?: string; city?: string; lat?: number; lon?: number };
  vat_number?: string;
  latest_finances?: { year: string; revenue?: number | null; net_income?: number | null };
  directors?: string[];
  labels?: string[];
  register_url: string;
}

const LABELS: Record<string, string> = {
  est_ess: "ESS",
  est_rge: "RGE",
  est_qualiopi: "Qualiopi",
  est_bio: "Bio",
  est_societe_mission: "Société à mission",
  est_entrepreneur_individuel: "Sole trader",
  est_organisme_formation: "Training organisation",
  est_association: "Association",
  est_siae: "SIAE",
  est_patrimoine_vivant: "EPV",
};

export function toCompany(r: RawCompany, withDirectors = false): Company {
  const years = Object.keys(r.finances ?? {}).sort();
  const last = years.length ? years[years.length - 1] : undefined;
  const band = r.tranche_effectif_salarie ?? undefined;
  const c: Company = {
    siren: r.siren,
    name: r.nom_complet ?? r.siren,
    status: r.etat_administratif === "A" ? "active" : r.etat_administratif === "C" ? "closed" : "unknown",
    created: r.date_creation,
    closed: r.date_fermeture ?? undefined,
    naf: r.activite_principale,
    category: r.categorie_entreprise ?? undefined,
    headcount: band
      ? `${HEADCOUNT_BANDS[band] ?? band}${r.annee_tranche_effectif_salarie ? ` (${r.annee_tranche_effectif_salarie})` : ""}`
      : undefined,
    legal_form_code: r.nature_juridique,
    open_establishments: r.nombre_etablissements_ouverts,
    head_office: r.siege && {
      siret: r.siege.siret,
      address: r.siege.adresse,
      postcode: r.siege.code_postal,
      city: r.siege.libelle_commune,
      lat: r.siege.latitude ? Number(r.siege.latitude) : undefined,
      lon: r.siege.longitude ? Number(r.siege.longitude) : undefined,
    },
    vat_number: r.tva ?? undefined,
    latest_finances: last
      ? { year: last, revenue: r.finances![last].ca ?? null, net_income: r.finances![last].resultat_net ?? null }
      : undefined,
    labels: Object.entries(LABELS)
      .filter(([k]) => r.complements?.[k] === true)
      .map(([, v]) => v),
    register_url: `https://annuaire-entreprises.data.gouv.fr/entreprise/${r.siren}`,
  };
  if (withDirectors) {
    c.directors = (r.dirigeants ?? []).map((d) =>
      d.type_dirigeant === "personne morale"
        ? `${d.denomination ?? "?"} (${d.qualite ?? "role unknown"})`
        : `${[d.prenoms, d.nom].filter(Boolean).join(" ")} (${d.qualite ?? "role unknown"})`,
    );
  }
  return c;
}

export function normaliseSiren(input: string): string | null {
  const digits = input.replace(/\s/g, "");
  if (/^\d{14}$/.test(digits)) return digits.slice(0, 9); // SIRET -> SIREN
  return /^\d{9}$/.test(digits) ? digits : null;
}

export class SireneApi {
  constructor(private http: JsonClient) {}

  async search(f: SearchFilters) {
    const raw = await this.http.get<RawSearch>("/search", {
      ...f,
      per_page: Math.min(f.per_page ?? 10, 25),
      page: f.page ?? 1,
    });
    return {
      total: raw.total_results,
      page: raw.page,
      total_pages: raw.total_pages,
      companies: raw.results.map((r) => toCompany(r)),
    };
  }

  async near(p: {
    lat: number;
    long: number;
    radius: number;
    activite_principale?: string;
    section_activite_principale?: string;
    page?: number;
    per_page?: number;
  }) {
    const raw = await this.http.get<RawSearch>("/near_point", {
      ...p,
      radius: Math.min(p.radius, 50),
      per_page: Math.min(p.per_page ?? 10, 25),
      page: p.page ?? 1,
    });
    return {
      total: raw.total_results,
      page: raw.page,
      total_pages: raw.total_pages,
      companies: raw.results.map((r) => toCompany(r)),
    };
  }

  async get(sirenOrSiret: string): Promise<Company | null> {
    const siren = normaliseSiren(sirenOrSiret);
    if (!siren) throw new Error("Give a 9-digit SIREN or a 14-digit SIRET");
    const raw = await this.http.get<RawSearch>("/search", { q: siren, per_page: 1 });
    const hit = raw.results.find((r) => r.siren === siren);
    return hit ? toCompany(hit, true) : null;
  }
}
