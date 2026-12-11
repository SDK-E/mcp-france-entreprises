# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Hosted mode: `MCP_TRANSPORT=http` serves the tools over Streamable HTTP at `/mcp` (stateless, with Host header checks on `/mcp`, and a `GET /healthz` that answers health checks from any host), plus a Docker image on the GitHub container registry.
- `server.json` and `mcpName`, so each release is listed in the official MCP Registry.
- Each tool's annotations now carry its title too, as connector directories read it from there.
- README links the listing in Claude's connector directory.
- Public endpoint at `https://mcp-france.sdk.enterprises/mcp`, listed under `remotes` in `server.json`, with a [privacy notice](PRIVACY.md).

### Under the hood

- Releases publish to npm through trusted publishing (GitHub OIDC) instead of a stored npm token.

## [0.1.0] - 2026-12-10

### Added

- `search_companies`: search the French company register by name, address or director, with filters for activity, place, size, legal form, status and revenue.
- `get_company`: one company by SIREN or SIRET, with directors, labels and latest filed finances.
- `companies_near`: companies with an establishment within 50 km of a point.
- `company_announcements`: BODACC legal announcements for a company, with family and date filters.
- Rate limiting, timeouts and up to two retries on HTTP 408, 429 and 5xx (honouring Retry-After).

### Under the hood

- HTTP calls use [ky](https://github.com/sindresorhus/ky) for timeouts and retries, and [p-throttle](https://github.com/sindresorhus/p-throttle) for the rate limit.
- Settings are validated with zod; an invalid value stops the server with a clear message.
- Requires Node.js 24 or later; CI runs on the two latest LTS lines. Built on the latest dependency versions.

[Unreleased]: https://github.com/SDK-E/mcp-france-entreprises/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/SDK-E/mcp-france-entreprises/releases/tag/v0.1.0
