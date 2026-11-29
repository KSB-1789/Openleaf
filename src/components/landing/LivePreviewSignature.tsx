'use client';

import React, { useMemo, useState } from 'react';
import { renderLatexDocument } from '@/lib/latex-renderer';

const SNIPPETS = [
  {
    id: 'theorem',
    label: 'Theorem',
    code: String.raw`\section{Convergence}
If $a_n \to L$ and $b_n \to M$, then
\[
  a_n + b_n \longrightarrow L + M.
\]`,
  },
  {
    id: 'integral',
    label: 'Gaussian',
    code: String.raw`\section{Gaussian Integral}
For $a > 0$,
\[
  \int_{-\infty}^{\infty} e^{-a x^2}\,dx = \sqrt{\frac{\pi}{a}}.
\]`,
  },
];

export default function LivePreviewSignature() {
  const [source, setSource] = useState(SNIPPETS[0].code);
  const [activeSnippet, setActiveSnippet] = useState(SNIPPETS[0].id);

  const html = useMemo(
    () => renderLatexDocument(source, { latexStyle: 'tagged' }),
    [source]
  );

  return (
    <div className="home-signature" aria-label="Interactive LaTeX preview">
      <div className="home-signature-bar">
        <span className="home-signature-title">main.tex</span>
        <div className="home-signature-tabs" role="group" aria-label="Example snippets">
          {SNIPPETS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={activeSnippet === item.id ? 'is-active' : ''}
              onClick={() => {
                setActiveSnippet(item.id);
                setSource(item.code);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <div className="home-signature-grid">
        <textarea
          className="home-signature-editor"
          value={source}
          onChange={(e) => setSource(e.target.value)}
          spellCheck={false}
          aria-label="Try editing LaTeX"
        />
        <div
          className="home-signature-preview latex-compiled-doc"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>
    </div>
  );
}

