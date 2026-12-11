# mcp-france-entreprises

[![CI](https://github.com/SDK-E/mcp-france-entreprises/actions/workflows/ci.yml/badge.svg)](https://github.com/SDK-E/mcp-france-entreprises/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

An [MCP](https://modelcontextprotocol.io) server that gives AI assistants (Claude, Cursor, any MCP client) direct access to **official French company data**. No API key, no account: it uses two free public sources.

- **[API Recherche d'entreprises](https://recherche-entreprises.api.gouv.fr/docs/)** (data.gouv.fr): the company register built from Insee Sirene and the RNE.
- **[BODACC](https://bodacc-datadila.opendatasoft.com/)** (DILA): legal announcements: creations, changes, sales, accounts filed, insolvency proceedings, removals.

Made by [SDK Enterprises](https://sdk.enterprises), an AI and software studio in Paris.

Listed in Claude's connector directory: [France companies (Sirene and BODACC)](https://claude.ai/directory/france-companies).

## Tools

| Tool                    | What it does                                                                                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `search_companies`      | Search by name, address or director; filter by NAF code, postcode, département, region, size category, headcount band, legal form, status and revenue |
| `get_company`           | One company by SIREN or SIRET: status, head office, activity, headcount, latest finances, labels (ESS, RGE, Qualiopi…), directors                     |
| `companies_near`        | Companies with an establishment within 50 km of a GPS point                                                                                           |
| `company_announcements` | BODACC announcements for a company, newest first, filterable by family and date                                                                       |

Example prompts:

- "Find active software companies (NAF 62.01Z) with 10 to 49 staff in Lyon."
- "Is SIREN 552 100 554 still active, and what has it published in the BODACC since 2020?"
- "List bakeries within 2 km of 48.8566, 2.3522."

## Install

### Use the public endpoint (nothing to install)

SDK Enterprises runs a public instance at **`https://mcp-france.sdk.enterprises/mcp`** (Streamable HTTP, no sign-in). In Claude, connect it from the [connector directory](https://claude.ai/directory/france-companies) in one click. In other clients, add the URL wherever they accept a remote MCP server. See [PRIVACY.md](PRIVACY.md) for what it logs.

In Claude Code:

```bash
claude mcp add --transport http france-entreprises https://mcp-france.sdk.enterprises/mcp
```

### Run it yourself

Requires Node.js 24 or later (the latest LTS is recommended).

```bash
git clone https://github.com/SDK-E/mcp-france-entreprises.git
cd mcp-france-entreprises
npm ci
npm run build
```

### Claude Desktop

Add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "france-entreprises": {
      "command": "node",
      "args": ["/absolute/path/to/mcp-france-entreprises/dist/index.js"]
    }
  }
}
```

### Claude Code

```bash
claude mcp add france-entreprises -- node /absolute/path/to/mcp-france-entreprises/dist/index.js
```

### From npm (coming soon)

The npm package `@sdk-e/mcp-france-entreprises` is not published yet. Once it is, `npx -y @sdk-e/mcp-france-entreprises` will replace the `node /absolute/path/...` commands above.

### Host your own (Streamable HTTP)

The server can run as a remote MCP server, for example behind a reverse proxy, so that Claude, ChatGPT and other clients connect by URL. It runs statelessly at `/mcp` and answers `GET /healthz`. From the cloned repository:

```bash
docker build -t mcp-france-entreprises .
docker run -p 3000:3000 -e MCP_ALLOWED_HOSTS=mcp.example.com mcp-france-entreprises
```

Without Docker: `MCP_TRANSPORT=http MCP_HTTP_HOST=0.0.0.0 MCP_ALLOWED_HOSTS=mcp.example.com node dist/index.js`.

## Settings

All optional, through environment variables:

| Variable             | Default                                                 |
| -------------------- | ------------------------------------------------------- |
| `FR_SIRENE_BASE_URL` | `https://recherche-entreprises.api.gouv.fr`             |
| `FR_BODACC_BASE_URL` | BODACC `annonces-commerciales` dataset on opendatasoft  |
| `FR_MAX_PER_SECOND`  | `5`, from 1 to 7 (the register API allows 7 per second) |
| `FR_TIMEOUT_MS`      | `15000`                                                 |
| `FR_USER_AGENT`      | `mcp-france-entreprises (+repository URL)`              |
| `MCP_TRANSPORT`      | `stdio`; `http` serves Streamable HTTP at `/mcp`        |
| `MCP_HTTP_HOST`      | `127.0.0.1` (`0.0.0.0` in the Docker image)             |
| `MCP_HTTP_PORT`      | `3000`                                                  |
| `MCP_ALLOWED_HOSTS`  | Host names accepted in HTTP mode, comma separated       |

## Good to know

- The register API leaves out companies that opted out of publication. For bulk work, use the Sirene dataset instead.
- Directors' names are public register data. Use them in line with the GDPR and the sources' terms ([data.gouv.fr terms](https://www.data.gouv.fr/pages/legal/cgu)); don't build marketing lists of private individuals from them.
- The server only reads. It never writes anywhere.
- The public endpoint shares the sources' rate limits between all its users. For heavy use, run your own copy.

## Development

```bash
npm ci
npm run check   # format, lint, typecheck, build and tests (HTTP is mocked)
```

See [CONTRIBUTING.md](CONTRIBUTING.md). Security issues: [SECURITY.md](SECURITY.md).

## Licence

MIT. Data: Licence Ouverte / Open Licence 2.0 (Etalab) for the register, and the DILA's reuse terms for the BODACC.
