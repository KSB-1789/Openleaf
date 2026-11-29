# Openleaf

**A free, open-source alternative to Overleaf.** Write, organize, preview, and export multi-file LaTeX projects right in your browser—no account or API key required.

**Live demo:** https://openleaf.karann.workers.dev/

`License: MIT` · `Next.js 15` · `Local-first` · `No API key` · `No TeX install needed`

Openleaf gives you a clean, distraction-free LaTeX workspace with an interactive KaTeX preview, multi-file tree, Beamer slide generator, and document converters. Adapted from [shaurya202/opentex](https://github.com/shaurya202/opentex).

- **Free and unlimited.** No project cap, no collaborator paywall, no compile timeout.
- **Local-first by default.** Your `.tex`, `.bib`, and `.tikz` files stay in your browser's storage. No account is required.
- **Works anywhere.** Runs in any modern browser on desktop or mobile, with optional GitHub push, `.zip` export, or account sync.
- **Not affiliated with Overleaf.** "Overleaf" is mentioned only to describe what this project is an alternative to, and Openleaf includes a one-click "Open in Overleaf" handoff when you want full cloud TeX Live compilation.

---

## Openleaf vs Overleaf

| Feature | Openleaf | Overleaf Free | Overleaf Paid |
| --- | --- | --- | --- |
| Price | Free forever | \$0 | Paid plans |
| Projects & files | Unlimited (browser storage) | Unlimited | Unlimited |
| Works without an account | Yes | No | No |
| Runs local-first | Yes | No | No |
| Open source | Yes (MIT) | Community Edition | No |
| Live math preview | Yes (KaTeX) | Cloud TeX Live | Cloud TeX Live |
| GitHub push & `.zip` export | Yes (built in) | Paid add-on | Yes |
| Beamer slides & format converters | Yes (`/app/slides`, `/app/tools`) | Manual packages | Manual packages |
| Local MCP adapter (`/api/mcp`) | Yes | No | No |

---

## What it does

- **Multi-file LaTeX editor (`/app`)**: Edit `main.tex`, `.bib`, `.tikz`, and `.md` files with open tabs, project search (`⌘ P`), file upload/rename/delete, and live brace-balance checking.
- **Live KaTeX preview**: Typesets equations, theorems, proofs, tables, and TikZ blocks as you edit, with Classic, Tagged, and Boxed theorem styles and zoom controls.
- **Where this project is saved**: Click the status pill in the topbar to see browser persistence, connect a GitHub repository (`owner/repo`) to push changes directly, download a `.zip` archive of the full project, or optionally sign in to sync snapshots.
- **Version history & settings**: Automatic compile checkpoints and manual snapshots with one-click restore, adjustable editor font size, and auto-compile toggle.
- **Companion tools**:
  - **Beamer slides (`/app/slides`)**: Turn structured notes into presentation decks across 6 themes and 5 palettes.
  - **Tools (`/app/tools`)**: Format, Translate, Templates, Convert (`.docx`, `.odt`, `.typ`, `.md`), Suggestions, and Sketch-to-SVG/TikZ.
  - **Library (`/app/conversions`)**: Browse and manage saved conversions and folders.
  - **Local MCP (`/api/mcp`)**: Provider-free MCP endpoint for Claude Code, Codex, or Cursor.

---

## Install & Run Locally

You need **Node.js 18+** and **npm**.

```bash
git clone https://github.com/KSB-1789/Openleaf.git
cd Openleaf
npm install
npm run dev
```

Then open `http://localhost:3000`.

For a production Node server:

```bash
npm run build
npm run start
```

### Deploy to Cloudflare Pages / Workers

Openleaf includes a static export pipeline (`scripts/export-static.mjs`) with caching and security headers in `public/_headers`:

- **Build command:** `npm run build:static`
- **Build output directory:** `out`

When deployed as a static site, Openleaf runs in local-first browser mode (including `.zip` export and direct GitHub push) and gracefully skips server-only account sync endpoints.

---

## Using it

- **Home (`/`)**: Try the interactive LaTeX-to-KaTeX preview directly on the landing page, or jump straight into `/app`.
- **Workspace (`/app`)**:
  - Desktop: File tree on the left, unified tab + view-mode bar (`Split`, `Code`, `PDF`), and an optional **Project details** inspector (collapsed by default).
  - Mobile: Bottom navigation bar for **Files**, **Code**, **Preview**, **History**, and **Details**, with slide-over drawers.
- **Keyboard shortcuts**: `⌘ P` (search project), `⌘ Enter` (compile/checkpoint), `⌘ S` (download `main.tex`).

---

## Known limitations

- **KaTeX preview vs full TeX Live**: The live preview uses KaTeX for instant client-side rendering. Custom/exotic CTAN packages won't render in the browser preview—use **Open in Overleaf** or download `.zip` for full `pdflatex`/`xelatex` compilation.
- **GitHub push**: Uses a personal access token stored in `sessionStorage` for the current browser session only.
- **Static hosting**: When served from static hosting (like `https://openleaf.karann.workers.dev/`), server-side account sync (`/api/projects`) is unavailable; browser persistence, `.zip` downloads, and GitHub push work without a backend.

---

## Project Structure

```text
Openleaf/
├── public/                 # _headers, manus-routes.json
├── scripts/
│   └── export-static.mjs   # Assembles prerendered pages into out/
├── src/
│   ├── app/
│   │   ├── api/            # Auth, project sync, local Openleaf, and MCP routes
│   │   ├── app/            # Workspace (/app), slides, tools, conversions, settings, help
│   │   ├── globals.css     # Cobalt tokens and responsive styles
│   │   └── page.tsx        # Home page with live preview signature
│   ├── components/
│   │   ├── app/            # SaveLocationPopover, SuiteTopNav, editor & picker modals
│   │   └── landing/        # LivePreviewSignature
│   ├── lib/                # KaTeX renderer, local AI, exporters, zip, storage, auth, db
│   └── types/              # Shared TypeScript definitions
├── tests/
│   └── core-selfcheck.mjs  # Renderer, exporter, tokenizer, and local engine checks
├── Dockerfile
├── next.config.ts
└── package.json
```

## Verification

```bash
npm run build:static
node tests/core-selfcheck.mjs
```

## License

MIT
