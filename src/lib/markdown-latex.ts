import katex from 'katex';

export interface MarkdownConvertOptions {
  smartEllipses?: boolean;
  hashEnumerators?: boolean;
  stripHeadingNumbers?: boolean;
}

function renderInlineMathSafe(math: string, displayMode: boolean): string {
  try {
    return katex.renderToString(math.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return `<code>${escapeHtml(math)}</code>`;
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function looksLikeMarkdown(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (/\\(begin|section|subsection|documentclass|usepackage)\b/.test(trimmed)) return false;
  const lines = trimmed.split('\n');
  let mdSignals = 0;
  for (const line of lines) {
    if (/^#{1,4}\s+\S/.test(line)) mdSignals += 2;
    if (/^[-*]\s+\S/.test(line) || /^(\d+\.|#\.?)\s+\S/.test(line)) mdSignals += 1;
    if (/^```/.test(line)) mdSignals += 2;
    if (/\*\*[^*]+\*\*/.test(line)) mdSignals += 1;
    if (/!\[[^\]]*\]\([^)]+\)/.test(line)) mdSignals += 2;
  }
  return mdSignals >= 2;
}

function convertInlineMarkdownToLatex(line: string, smartEllipses: boolean): string {
  const mathParts: string[] = [];
  let tokenized = line.replace(/\$\$[\s\S]*?\$\$|\$[^$\n]+?\$/g, (m) => {
    const idx = mathParts.length;
    mathParts.push(m);
    return `@@MATH_${idx}@@`;
  });

  if (smartEllipses) {
    tokenized = tokenized.replace(/\.\.\./g, '\\ldots{}');
  }

  tokenized = tokenized
    .replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (_m, alt, src, cap) => {
      const caption = cap || alt || 'Figure';
      return `\n\\begin{figure}[h]\n  \\centering\n  \\includegraphics[width=0.8\\linewidth]{${src}}\n  \\caption{${caption}}\n\\end{figure}\n`;
    })
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '\\href{$2}{$1}')
    .replace(/\*\*([^*]+)\*\*/g, '\\textbf{$1}')
    .replace(/\*([^*]+)\*/g, '\\textit{$1}')
    .replace(/`([^`]+)`/g, '\\texttt{$1}');

  return tokenized.replace(/@@MATH_(\d+)@@/g, (_m, idx) => mathParts[Number(idx)] ?? '');
}

export function markdownToLatex(md: string, options?: MarkdownConvertOptions): string {
  const smartEllipses = options?.smartEllipses ?? true;
  const hashEnumerators = options?.hashEnumerators ?? true;
  const stripHeadingNumbers = options?.stripHeadingNumbers ?? true;

  const lines = (md || '').replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inCode = false;
  let listMode: 'itemize' | 'enumerate' | null = null;

  const closeList = () => {
    if (listMode) {
      out.push(`\\end{${listMode}}`);
      listMode = null;
    }
  };

  for (const rawLine of lines) {
    if (/^```/.test(rawLine.trim())) {
      closeList();
      if (!inCode) {
        inCode = true;
        out.push('\\begin{verbatim}');
      } else {
        inCode = false;
        out.push('\\end{verbatim}');
      }
      continue;
    }
    if (inCode) {
      out.push(rawLine);
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(rawLine);
    if (headingMatch) {
      closeList();
      const level = headingMatch[1].length;
      let headingText = headingMatch[2].trim();
      if (stripHeadingNumbers) {
        headingText = headingText.replace(/^\d+(?:\.\d+)*\.?\s+/, '');
      }
      const cmd = level === 1 ? 'section' : level === 2 ? 'subsection' : 'subsubsection';
      out.push(`\\${cmd}{${convertInlineMarkdownToLatex(headingText, smartEllipses)}}`);
      continue;
    }

    const ulMatch = /^[-*]\s+(.+)$/.exec(rawLine.trim());
    if (ulMatch) {
      if (listMode !== 'itemize') {
        closeList();
        listMode = 'itemize';
        out.push('\\begin{itemize}');
      }
      out.push(`  \\item ${convertInlineMarkdownToLatex(ulMatch[1], smartEllipses)}`);
      continue;
    }

    const olRegex = hashEnumerators ? /^(?:\d+\.|#\.?)\s+(.+)$/ : /^\d+\.\s+(.+)$/;
    const olMatch = olRegex.exec(rawLine.trim());
    if (olMatch) {
      if (listMode !== 'enumerate') {
        closeList();
        listMode = 'enumerate';
        out.push('\\begin{enumerate}');
      }
      out.push(`  \\item ${convertInlineMarkdownToLatex(olMatch[1], smartEllipses)}`);
      continue;
    }

    const quoteMatch = /^>\s?(.*)$/.exec(rawLine.trim());
    if (quoteMatch) {
      closeList();
      out.push(`\\begin{quote}\n${convertInlineMarkdownToLatex(quoteMatch[1], smartEllipses)}\n\\end{quote}`);
      continue;
    }

    if (!rawLine.trim()) {
      closeList();
      out.push('');
      continue;
    }

    closeList();
    out.push(convertInlineMarkdownToLatex(rawLine, smartEllipses));
  }

  closeList();
  if (inCode) out.push('\\end{verbatim}');
  return out.join('\n');
}

export function latexToMarkdown(tex: string): string {
  let src = (tex || '').replace(/\r\n/g, '\n');
  const docMatch = /\\begin\{document\}([\s\S]*?)\\end\{document\}/.exec(src);
  if (docMatch) src = docMatch[1];

  src = src
    .replace(/\\maketitle\s*/g, '')
    .replace(/\\title\{([^}]*)\}/g, '# $1\n')
    .replace(/\\section\*?\{([^}]*)\}/g, '\n## $1\n')
    .replace(/\\subsection\*?\{([^}]*)\}/g, '\n### $1\n')
    .replace(/\\subsubsection\*?\{([^}]*)\}/g, '\n#### $1\n')
    .replace(/\\begin\{verbatim\}([\s\S]*?)\\end\{verbatim\}/g, (_m, code) => `\n\`\`\`\n${code.trim()}\n\`\`\`\n`)
    .replace(/\\begin\{itemize\}([\s\S]*?)\\end\{itemize\}/g, (_m, body) =>
      body.replace(/\\item\s+/g, '- ').trim()
    )
    .replace(/\\begin\{enumerate\}([\s\S]*?)\\end\{enumerate\}/g, (_m, body) => {
      let n = 1;
      return body.replace(/\\item\s+/g, () => `${n++}. `).trim();
    })
    .replace(/\\begin\{quote\}([\s\S]*?)\\end\{quote\}/g, (_m, q) =>
      q.trim().split('\n').map((l: string) => `> ${l}`).join('\n')
    )
    .replace(/\\textbf\{([^}]*)\}/g, '**$1**')
    .replace(/\\textit\{([^}]*)\}/g, '*$1*')
    .replace(/\\emph\{([^}]*)\}/g, '*$1*')
    .replace(/\\texttt\{([^}]*)\}/g, '`$1`')
    .replace(/\\href\{([^}]*)\}\{([^}]*)\}/g, '[$2]($1)')
    .replace(/\\ldots(?:\{\})?/g, '...')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return src;
}

function renderInlineMarkdownToHtml(line: string, smartEllipses: boolean): string {
  const mathParts: string[] = [];
  let tokenized = line.replace(/\$\$([\s\S]*?)\$\$|\$([^$\n]+?)\$/g, (m, disp, inl) => {
    const idx = mathParts.length;
    mathParts.push(renderInlineMathSafe(disp ?? inl, Boolean(disp)));
    return `@@MATH_${idx}@@`;
  });

  if (smartEllipses) {
    tokenized = tokenized.replace(/\.\.\./g, '…');
  }

  tokenized = escapeHtml(tokenized)
    .replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (_m, alt, src, cap) => {
      const label = cap || alt || src;
      return `<figure style="margin:12px 0;padding:10px 12px;border:1px solid #d9e1ea;border-radius:6px;background:#f8fafc;font-size:12px;color:#475569;">Image: <strong>${label}</strong> (<code>${src}</code>)</figure>`;
    })
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer" style="color:#2563eb;text-decoration:underline;">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code style="font-family:var(--font-code);font-size:0.9em;background:#f1f5f9;padding:1px 5px;border-radius:4px;">$1</code>');

  return tokenized.replace(/@@MATH_(\d+)@@/g, (_m, idx) => mathParts[Number(idx)] ?? '');
}

export function renderMarkdownToHtml(
  md: string,
  options?: { smartEllipses?: boolean; hashEnumerators?: boolean }
): string {
  const smartEllipses = options?.smartEllipses ?? true;
  const hashEnumerators = options?.hashEnumerators ?? true;

  const lines = (md || '').replace(/\r\n/g, '\n').split('\n');
  const html: string[] = [];
  let inCode = false;
  let codeLines: string[] = [];
  let listMode: 'ul' | 'ol' | null = null;

  const closeList = () => {
    if (listMode) {
      html.push(`</${listMode}>`);
      listMode = null;
    }
  };

  for (const rawLine of lines) {
    if (/^```/.test(rawLine.trim())) {
      closeList();
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        inCode = false;
        html.push(
          `<pre style="background:#f1f5f9;border:1px solid #e2e8f0;border-radius:6px;padding:12px;overflow-x:auto;font-family:var(--font-code);font-size:12px;"><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`
        );
      }
      continue;
    }
    if (inCode) {
      codeLines.push(rawLine);
      continue;
    }

    const h = /^(#{1,4})\s+(.+)$/.exec(rawLine);
    if (h) {
      closeList();
      const tag = `h${Math.min(4, h[1].length + 1)}`;
      html.push(`<${tag}>${renderInlineMarkdownToHtml(h[2], smartEllipses)}</${tag}>`);
      continue;
    }

    const ul = /^[-*]\s+(.+)$/.exec(rawLine.trim());
    if (ul) {
      if (listMode !== 'ul') {
        closeList();
        listMode = 'ul';
        html.push('<ul style="margin:8px 0 8px 20px;list-style:disc;">');
      }
      html.push(`<li>${renderInlineMarkdownToHtml(ul[1], smartEllipses)}</li>`);
      continue;
    }

    const olRegex = hashEnumerators ? /^(?:\d+\.|#\.?)\s+(.+)$/ : /^\d+\.\s+(.+)$/;
    const ol = olRegex.exec(rawLine.trim());
    if (ol) {
      if (listMode !== 'ol') {
        closeList();
        listMode = 'ol';
        html.push('<ol style="margin:8px 0 8px 20px;list-style:decimal;">');
      }
      html.push(`<li>${renderInlineMarkdownToHtml(ol[1], smartEllipses)}</li>`);
      continue;
    }

    const quote = /^>\s?(.*)$/.exec(rawLine.trim());
    if (quote) {
      closeList();
      html.push(`<blockquote style="margin:10px 0;padding:4px 12px;border-left:3px solid #2563eb;color:#475569;">${renderInlineMarkdownToHtml(quote[1], smartEllipses)}</blockquote>`);
      continue;
    }

    if (!rawLine.trim()) {
      closeList();
      continue;
    }

    closeList();
    html.push(`<p>${renderInlineMarkdownToHtml(rawLine, smartEllipses)}</p>`);
  }

  closeList();
  if (inCode) {
    html.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
  }
  return html.join('\n');
}

