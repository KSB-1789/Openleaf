'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookMarked, Image as ImageIcon, Plus, Sigma, Table2, X } from 'lucide-react';

type BibEntry = {
  key: string;
  title: string;
  author: string;
  year: string;
};

const SYMBOLS = [
  { label: 'α', tex: '\\alpha' },
  { label: 'β', tex: '\\beta' },
  { label: 'γ', tex: '\\gamma' },
  { label: 'ε', tex: '\\varepsilon' },
  { label: 'λ', tex: '\\lambda' },
  { label: 'π', tex: '\\pi' },
  { label: '∑', tex: '\\sum_{i=1}^{n}' },
  { label: '∫', tex: '\\int_{a}^{b}' },
  { label: 'a/b', tex: '\\frac{a}{b}' },
  { label: '√', tex: '\\sqrt{x}' },
  { label: '∞', tex: '\\infty' },
  { label: '→', tex: '\\to' },
  { label: '≤', tex: '\\leq' },
  { label: '≥', tex: '\\geq' },
  { label: '≠', tex: '\\neq' },
  { label: '≈', tex: '\\approx' },
  { label: '∈', tex: '\\in' },
  { label: '∀', tex: '\\forall' },
  { label: '∇', tex: '\\nabla' },
  { label: 'ℝ', tex: '\\mathbb{R}' },
];

const SNIPPETS = [
  {
    id: 'table',
    label: 'Table',
    icon: Table2,
    tex: String.raw`\begin{table}[h]
  \centering
  \begin{tabular}{lcc}
    \hline
    Method & Score & Notes \\
    \hline
    Baseline & 0.82 & Initial \\
    Ours & 0.94 & Improved \\
    \hline
  \end{tabular}
  \caption{Comparison results.}
\end{table}`,
  },
  {
    id: 'figure',
    label: 'Figure',
    icon: ImageIcon,
    tex: String.raw`\begin{figure}[h]
  \centering
  \includegraphics[width=0.8\linewidth]{assets/diagram.tikz}
  \caption{Diagram caption.}
\end{figure}`,
  },
  {
    id: 'equation',
    label: 'Equation',
    icon: Sigma,
    tex: String.raw`\[
  f(x) = \int_{-\infty}^{\infty} \hat{f}(\xi)\,e^{2\pi i \xi x}\,d\xi
\]`,
  },
];

function parseBibEntries(files: Record<string, string>): BibEntry[] {
  const entries: BibEntry[] = [];
  for (const [path, content] of Object.entries(files)) {
    if (!path.endsWith('.bib')) continue;
    const regex = /@\w+\s*\{\s*([^,\s]+)\s*,([\s\S]*?)\n\}/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(content)) !== null) {
      const key = match[1].trim();
      const body = match[2];
      const title = /title\s*=\s*\{([^}]*)\}/i.exec(body)?.[1]?.trim() || key;
      const author = /author\s*=\s*\{([^}]*)\}/i.exec(body)?.[1]?.trim() || 'Unknown';
      const year = /year\s*=\s*\{([^}]*)\}/i.exec(body)?.[1]?.trim() || '';
      entries.push({ key, title, author, year });
    }
  }
  return entries;
}

type InsertPopoverProps = {
  files: Record<string, string>;
  onInsert: (tex: string) => void;
};

export default function InsertPopover({ files, onInsert }: InsertPopoverProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'elements' | 'symbols' | 'cite'>('elements');
  const [citeQuery, setCiteQuery] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  const bibEntries = useMemo(() => parseBibEntries(files), [files]);
  const filteredBib = useMemo(() => {
    const needle = citeQuery.trim().toLowerCase();
    if (!needle) return bibEntries;
    return bibEntries.filter(
      (e) =>
        e.key.toLowerCase().includes(needle) ||
        e.title.toLowerCase().includes(needle) ||
        e.author.toLowerCase().includes(needle) ||
        e.year.includes(needle)
    );
  }, [bibEntries, citeQuery]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="insert-popover-anchor" ref={ref}>
      <button
        type="button"
        className="toolbar-icon small"
        onClick={() => setOpen((p) => !p)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Insert table, figure, math symbol, or citation"
      >
        <Plus size={14} />
        <span className="insert-btn-label">Insert</span>
      </button>

      {open && (
        <div className="insert-popover" role="dialog" aria-label="Insert into document">
          <div className="insert-popover-tabs">
            <button type="button" className={tab === 'elements' ? 'is-active' : ''} onClick={() => setTab('elements')}>
              Elements
            </button>
            <button type="button" className={tab === 'symbols' ? 'is-active' : ''} onClick={() => setTab('symbols')}>
              Symbols
            </button>
            <button type="button" className={tab === 'cite' ? 'is-active' : ''} onClick={() => setTab('cite')}>
              Cite
            </button>
            <button type="button" className="mini-icon-button" onClick={() => setOpen(false)} aria-label="Close insert menu">
              <X size={14} />
            </button>
          </div>

          {tab === 'elements' && (
            <div className="insert-elements-list">
              {SNIPPETS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="insert-element-btn"
                    onClick={() => {
                      onInsert(item.tex);
                      setOpen(false);
                    }}
                  >
                    <Icon size={15} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'symbols' && (
            <div className="insert-symbols-grid">
              {SYMBOLS.map((sym) => (
                <button
                  key={sym.tex}
                  type="button"
                  className="insert-symbol-btn"
                  title={sym.tex}
                  onClick={() => {
                    onInsert(sym.tex);
                    setOpen(false);
                  }}
                >
                  {sym.label}
                </button>
              ))}
            </div>
          )}

          {tab === 'cite' && (
            <div className="insert-cite-panel">
              <input
                type="text"
                className="insert-cite-search"
                placeholder="Search author, title, or year…"
                value={citeQuery}
                onChange={(e) => setCiteQuery(e.target.value)}
                aria-label="Search bibliography"
              />
              {filteredBib.length === 0 ? (
                <p className="insert-cite-empty">No matching entries in .bib files.</p>
              ) : (
                <div className="insert-cite-list">
                  {filteredBib.map((entry) => (
                    <button
                      key={entry.key}
                      type="button"
                      className="insert-cite-row"
                      onClick={() => {
                        onInsert(`\\cite{${entry.key}}`);
                        setOpen(false);
                      }}
                    >
                      <BookMarked size={14} />
                      <div>
                        <strong>{entry.title}</strong>
                        <span>{entry.author}{entry.year ? ` · ${entry.year}` : ''}</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

