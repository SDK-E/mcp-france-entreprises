# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- HTTP calls now use [ky](https://github.com/sindresorhus/ky) (timeout, retries that honour Retry-After) and [p-throttle](https://github.com/sindresorhus/p-throttle) (rate limit) instead of custom code.
- Settings are validated with zod; an invalid value now stops the server with a clear message instead of being ignored.
- Requires Node.js 24 or later; CI runs on the two latest LTS lines. Dependencies updated to their latest versions (zod 4, ESLint 10, TypeScript 6).

## [0.1.0] - 2026-12-10

### Added

- `search_companies`: search the French company register by name, address or director, with filters for activity, place, size, legal form, status and revenue.
- `get_company`: one company by SIREN or SIRET, with directors, labels and latest filed finances.
- `companies_near`: companies with an establishment within 50 km of a point.
- `company_announcements`: BODACC legal announcements for a company, with family and date filters.
- Rate limiting, timeouts and one retry on HTTP 429 or 503.

[Unreleased]: https://github.com/SDK-E/mcp-france-entreprises/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/SDK-E/mcp-france-entreprises/releases/tag/v0.1.0
