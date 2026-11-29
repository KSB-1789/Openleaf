# Openleaf

Openleaf is a local-first, Overleaf-style LaTeX workspace. It converts handwritten math notes, textbook pages, and PDFs into clean LaTeX, Beamer slide decks, Word/Typst/Markdown exports, and TikZ diagrams without requiring an account or external API key.

## Running Locally

```bash
npm install
npm run dev
```

Or build and start the production server:

```bash
npm run build
npm run start
```

## Product conventions

- Anonymous use is the default. Keep the editor and conversion tools usable with browser persistence only.
- Optional sign-in uses the managed WebDev authentication flow. Signed-in users can sync project snapshots through `/api/projects`.
- The built-in Openleaf Local Engine is deterministic and provider-free. Do not add external provider gates, telemetry, credential cookies, or API-key requirements.
- Keep the `/manus-routes.json` manifest limited to page routes; API routes are not listed there.
- The `/api/mcp` endpoint is a local MCP adapter and must remain usable without an account.
