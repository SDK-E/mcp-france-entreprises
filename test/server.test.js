import { test } from "node:test";
import { request } from "node:http";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer, makeDeps } from "../dist/server.js";
import { loadConfig } from "../dist/config.js";
import { normaliseSiren, toCompany } from "../dist/sirene.js";
import { JsonClient } from "../dist/http.js";
import { listen } from "../dist/remote.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const company = {
  siren: "850513912",
  nom_complet: "HICHAM SADDEK (SADDEK ENTREPRISES)",
  etat_administratif: "A",
  date_creation: "2019-04-23",
  activite_principale: "62.01Z",
  categorie_entreprise: "PME",
  nature_juridique: "1000",
  tranche_effectif_salarie: "NN",
  nombre_etablissements_ouverts: 1,
  tva: "FR10850513912",
  siege: {
    siret: "85051391200020",
    adresse: "44 RUE PASQUIER 75008 PARIS",
    code_postal: "75008",
    libelle_commune: "PARIS",
    latitude: "48.87",
    longitude: "2.32",
  },
  dirigeants: [{ nom: "DOE", prenoms: "Jane", qualite: "Président", type_dirigeant: "personne physique" }],
  finances: { 2023: { ca: 100, resultat_net: 10 }, 2024: { ca: 200, resultat_net: 20 } },
  complements: { est_ess: false, est_entrepreneur_individuel: true },
};

function mockFetch(calls) {
  return async (request) => {
    calls.push(request.url);
    const u = new URL(request.url);
    if (u.pathname.endsWith("/records")) {
      return Response.json({
        total_count: 1,
        results: [
          {
            id: "x",
            dateparution: "2024-05-01",
            familleavis_lib: "Dépôts des comptes",
            typeavis_lib: "Avis initial",
            commercant: "ACME",
            ville: "Paris",
            tribunal: "GREFFE",
            depot: JSON.stringify({ typeDepot: "Comptes annuels", dateCloture: "2023-12-31" }),
            url_complete: "https://www.bodacc.fr/x",
          },
        ],
      });
    }
    return Response.json({ results: [company], total_results: 1, page: 1, per_page: 10, total_pages: 1 });
  };
}

async function connect(calls) {
  const server = createServer(makeDeps({ ...loadConfig({}), maxPerSecond: 100 }, mockFetch(calls)));
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1" });
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}

test("normaliseSiren accepts SIREN, SIRET and spaces", () => {
  assert.equal(normaliseSiren("850 513 912"), "850513912");
  assert.equal(normaliseSiren("85051391200020"), "850513912");
  assert.equal(normaliseSiren("123"), null);
});

test("toCompany maps the register record", () => {
  const c = toCompany(company, true);
  assert.equal(c.status, "active");
  assert.equal(c.headcount, "not an employer");
  assert.deepEqual(c.latest_finances, { year: "2024", revenue: 200, net_income: 20 });
  assert.deepEqual(c.labels, ["Sole trader"]);
  assert.deepEqual(c.directors, ["Jane DOE (Président)"]);
  assert.equal(c.head_office.lat, 48.87);
});

test("lists the four tools", async () => {
  const client = await connect([]);
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), [
    "companies_near",
    "company_announcements",
    "get_company",
    "search_companies",
  ]);
});

test("every tool is read-only and carries a title for directories", async () => {
  const client = await connect([]);
  const { tools } = await client.listTools();
  for (const t of tools) {
    assert.equal(t.annotations?.readOnlyHint, true, t.name);
    assert.equal(t.annotations?.openWorldHint, true, t.name);
    assert.equal(t.annotations?.title, t.title, t.name);
    assert.ok(t.title, t.name);
  }
});

test("search_companies passes filters and caps per_page at 25", async () => {
  const calls = [];
  const client = await connect(calls);
  const r = await client.callTool({
    name: "search_companies",
    arguments: { q: "saddek", departement: "75", per_page: 25 },
  });
  const u = new URL(calls[0]);
  assert.equal(u.pathname, "/search");
  assert.equal(u.searchParams.get("departement"), "75");
  assert.equal(u.searchParams.get("per_page"), "25");
  assert.equal(JSON.parse(r.content[0].text).companies[0].siren, "850513912");
});

test("get_company accepts a SIRET and returns directors", async () => {
  const client = await connect([]);
  const r = await client.callTool({ name: "get_company", arguments: { siren: "85051391200020" } });
  assert.equal(r.isError, undefined);
  assert.equal(JSON.parse(r.content[0].text).directors.length, 1);
});

test("get_company rejects a bad identifier", async () => {
  const client = await connect([]);
  const r = await client.callTool({ name: "get_company", arguments: { siren: "abc" } });
  assert.equal(r.isError, true);
});

test("companies_near calls /near_point", async () => {
  const calls = [];
  const client = await connect(calls);
  await client.callTool({ name: "companies_near", arguments: { lat: 48.87, long: 2.32, radius: 2 } });
  assert.equal(new URL(calls[0]).pathname, "/near_point");
});

test("company_announcements builds the BODACC query and summarises", async () => {
  const calls = [];
  const client = await connect(calls);
  const r = await client.callTool({
    name: "company_announcements",
    arguments: { siren: "850513912", family: "Dépôts des comptes", since: "2020-01-01" },
  });
  const where = new URL(calls[0]).searchParams.get("where");
  assert.match(where, /registre like "850513912"/);
  assert.match(where, /familleavis_lib = "Dépôts des comptes"/);
  assert.match(where, /dateparution >= date'2020-01-01'/);
  const out = JSON.parse(r.content[0].text);
  assert.equal(out.announcements[0].summary, "Comptes annuels · year end 2023-12-31");
});

test("JsonClient retries once on 429", async () => {
  let n = 0;
  const f = async () =>
    ++n === 1
      ? new Response("slow down", { status: 429, headers: { "retry-after": "0" } })
      : Response.json({ ok: true });
  const c = new JsonClient("https://x.test", { userAgent: "t", timeoutMs: 1000, maxPerSecond: 100 }, f);
  assert.deepEqual(await c.get("/a", {}), { ok: true });
  assert.equal(n, 2);
});

test("JsonClient surfaces API errors", async () => {
  const f = async () => new Response("bad", { status: 400 });
  const c = new JsonClient("https://x.test", { userAgent: "t", timeoutMs: 1000, maxPerSecond: 100 }, f);
  await assert.rejects(c.get("/a", {}), /answered 400/);
});

test("summarise handles judgments, creations and removals", async () => {
  const { summarise } = await import("../dist/bodacc.js");
  assert.equal(
    summarise({ radiationaurcs: JSON.stringify({ radiationPM: "O" }) }),
    "company removed from the register",
  );
  assert.equal(
    summarise({
      acte: JSON.stringify({ dateImmatriculation: "2026-12-07", creation: { categorieCreation: "Immatriculation" } }),
    }),
    "Immatriculation · registered 2026-12-07",
  );
  assert.match(
    summarise({
      jugement: JSON.stringify({ nature: "Redressement", date: "2026-12-07", complementJugement: "x".repeat(500) }),
    }),
    /^Redressement · judgment date 2026-12-07 · x+\.\.\.$/,
  );
});

test("loadConfig reads overrides and rejects invalid values", () => {
  assert.equal(loadConfig({ FR_TIMEOUT_MS: "2000" }).timeoutMs, 2000);
  assert.equal(loadConfig({}).maxPerSecond, 5);
  assert.throws(() => loadConfig({ FR_MAX_PER_SECOND: "50" }), /Invalid settings/);
  assert.throws(() => loadConfig({ FR_SIRENE_BASE_URL: "not a url" }), /Invalid settings/);
  assert.equal(loadConfig({}).transport, "stdio");
  assert.deepEqual(loadConfig({ MCP_ALLOWED_HOSTS: "mcp.example.com, localhost" }).allowedHosts, [
    "mcp.example.com",
    "localhost",
  ]);
  assert.throws(() => loadConfig({ MCP_TRANSPORT: "sse" }), /Invalid settings/);
});

test("serves the tools over Streamable HTTP", async (t) => {
  const calls = [];
  const deps = makeDeps(loadConfig({}), mockFetch(calls));
  const http = await listen(deps, { httpHost: "127.0.0.1", httpPort: 0 });
  t.after(() => http.close());
  const base = `http://127.0.0.1:${http.address().port}`;

  const client = new Client({ name: "test", version: "0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)));
  const { tools } = await client.listTools();
  assert.equal(tools.length, 4);
  const result = await client.callTool({ name: "get_company", arguments: { siren: "850513912" } });
  assert.equal(result.isError, undefined);
  await client.close();

  assert.equal((await fetch(`${base}/mcp`)).status, 405);
  assert.deepEqual(await (await fetch(`${base}/healthz`)).json(), { status: "ok" });
  const foreign = await new Promise((resolve, reject) => {
    request(`${base}/mcp`, { method: "POST", headers: { host: "evil.example" } }, (res) => {
      res.resume();
      resolve(res.statusCode);
    })
      .on("error", reject)
      .end();
  });
  assert.equal(foreign, 403);
});

test("answers health checks from any host when host names are restricted", async (t) => {
  const deps = makeDeps(loadConfig({}), mockFetch([]));
  const http = await listen(deps, { httpHost: "127.0.0.1", httpPort: 0, allowedHosts: ["mcp.example.com"] });
  t.after(() => http.close());
  const base = `http://127.0.0.1:${http.address().port}`;
  assert.equal((await fetch(`${base}/healthz`)).status, 200);
  assert.equal((await fetch(`${base}/mcp`, { method: "POST" })).status, 403);
});
