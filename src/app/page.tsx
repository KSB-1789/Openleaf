import React from 'react';
import Link from 'next/link';
import LivePreviewSignature from '@/components/landing/LivePreviewSignature';
import ThemeToggleButton from '@/components/ThemeToggleButton';

const STRUCTURED_DATA = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Openleaf',
  applicationCategory: 'ProductivityApplication',
  operatingSystem: 'Web',
  url: 'https://openleaf.karann.workers.dev/',
  description:
    'A free, local-first LaTeX workspace with live KaTeX preview, templates, Beamer slides, and Markdown support.',
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
});

export default function HomePage() {
  return (
    <div className="home-shell">
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: STRUCTURED_DATA }} />
      <header className="home-header">
        <div className="home-container home-nav">
          <Link href="/" className="home-wordmark">
            <span className="workspace-mark" aria-hidden="true"><span>∕</span><span>∕</span><span>∕</span></span>
            <span>Openleaf</span>
          </Link>
          <nav className="home-links" aria-label="Primary">
            <Link href="/app">Projects</Link>
            <Link href="/app/tools">Tools</Link>
            <Link href="/app/slides">Slides</Link>
            <Link href="/app/help">Help</Link>
          </nav>
          <div className="workspace-top-actions">
            <ThemeToggleButton />
            <Link href="/app" className="home-cta">
              Open projects
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content">
        <section className="home-hero">
          <div className="home-container home-hero-grid">
            <div className="home-hero-copy">
              <h1>Write LaTeX without the setup.</h1>
              <p>
                A local-first LaTeX workspace with live math preview, templates, and instant exports.
              </p>
              <div className="home-hero-actions">
                <Link href="/app" className="home-cta home-cta-lg">
                  Open projects
                </Link>
                <Link href="/app/tools" className="home-secondary">
                  Explore tools
                </Link>
              </div>
            </div>
            <div className="home-hero-stage">
              <LivePreviewSignature />
            </div>
          </div>
        </section>

        <section className="home-section">
          <div className="home-container">
            <h2 className="home-section-head">Built for focused writing</h2>
            <div className="home-pillars">
              <div className="home-pillar">
                <h3>Projects &amp; templates</h3>
                <p>
                  Create papers, theses, CVs, and Beamer decks with multi-file folders, bibliographies, and Markdown support.
                </p>
              </div>
              <div className="home-pillar">
                <h3>Live KaTeX preview</h3>
                <p>
                  See equations, theorems, and proofs typeset as you type, then export clean .tex, .md, .zip, or PDF files.
                </p>
              </div>
              <div className="home-pillar">
                <h3>Your files, anywhere</h3>
                <p>
                  Work offline in your browser by default, push directly to GitHub, or sign in to sync snapshots across devices.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="home-section home-section-tinted">
          <div className="home-container">
            <h2 className="home-section-head">Included tools</h2>
            <div className="home-tools-list">
              <Link href="/app/slides" className="home-tool-row">
                <div>
                  <strong>Beamer slides</strong>
                  <span>Turn structured LaTeX notes into clean presentation decks.</span>
                </div>
                <span className="home-tool-action">Open slides</span>
              </Link>
              <Link href="/app/tools" className="home-tool-row">
                <div>
                  <strong>Format, translate, and convert</strong>
                  <span>Export to Word, ODT, Typst, Markdown, or sketch-to-TikZ vectors.</span>
                </div>
                <span className="home-tool-action">Open tools</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="home-footer">
        <div className="home-container home-footer-inner">
          <span className="home-footer-brand">Openleaf</span>
          <nav className="home-footer-links" aria-label="Footer">
            <Link href="/app">Projects</Link>
            <Link href="/app/tools">Tools</Link>
            <Link href="/app/slides">Slides</Link>
            <Link href="/app/settings">Settings</Link>
            <Link href="/app/help">Help</Link>
            <a href="https://github.com/KSB-1789/Openleaf" target="_blank" rel="noreferrer">GitHub</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
