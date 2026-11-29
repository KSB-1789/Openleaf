# Openleaf

Open-source, local-first Overleaf-style LaTeX workspace. Write, organize, preview, and export multi-file LaTeX projects in the browser with no account or external API key required. Adapted from [shaurya202/opentex](https://github.com/shaurya202/opentex).

## Features

- **Multi-file LaTeX Workspace (`/app`)**: Resizable split code editor and live KaTeX document preview, open file tabs, project search (`⌘ P`), file upload/rename/delete, and live syntax brace checking.
- **Where This Project Is Saved**: Clickable status pill showing browser persistence, optional account sync (`/api/projects`), direct GitHub repository push, and one-click `.zip` project archive download.
- **Version History & Settings**: Local compile checkpoints with one-click restore, Classic/Tagged/Boxed theorem styles, adjustable editor font size, and auto-compile toggle.
- **Exports & Overleaf Handoff**: Download `.tex`, `.zip`, or rendered PDF, or open `main.tex` directly in Overleaf.
- **Conversion & Slide Suite**:
  - `/app/slides` — Beamer slide deck generator.
  - `/app/tools` — Format, Translate, Templates, Convert (`.docx`, `.odt`, `.typ`, `.md`), Suggestions, and Sketch-to-SVG/TikZ.
  - `/app/conversions` — Saved conversions and folders.
  - `/api/mcp` — Local, provider-free MCP adapter for Claude Code, Codex, Cursor, or Claude Desktop.

## Quick Start

```bash
npm install
npm run dev
```

Or build and run the Node server:

```bash
npm run build
npm run start
```

## Deploying to Cloudflare Pages

Openleaf includes a static export pipeline (`scripts/export-static.mjs`) with Cloudflare Pages `_redirects` and `_headers` in `public/`:

- **Build command:** `npm run build:static`
- **Build output directory:** `out`

When deployed as a static site on Cloudflare Pages, Openleaf automatically runs in local-first browser mode (with `.zip` export and GitHub push) and gracefully skips server-only account sync endpoints.

## Project Structure

```text
Openleaf/
├── public/                 # Static assets, _redirects, _headers, manus-routes.json
├── scripts/
│   └── export-static.mjs   # Assembles prerendered pages into out/
├── src/
│   ├── app/
│   │   ├── api/            # Auth, project sync, local Openleaf, and MCP routes
│   │   ├── app/            # Workspace (/app), slides, tools, conversions, settings, help
│   │   ├── globals.css     # Workspace tokens and Hallmark modern-minimal styles
│   │   └── layout.tsx      # Root layout and font variables
│   ├── components/app/     # Editor pane, conversion picker, SaveLocationPopover
│   ├── lib/                # KaTeX renderer, local AI, exporters, zip, storage, auth, db
│   └── types/              # Shared TypeScript definitions
├── tests/
│   └── core-selfcheck.mjs  # Renderer, exporter, tokenizer, and local engine checks
├── Dockerfile              # Container build for Node server deployment
├── next.config.ts
└── package.json
```

## Verification

```bash
npm run build:static
node tests/core-selfcheck.mjs
```
