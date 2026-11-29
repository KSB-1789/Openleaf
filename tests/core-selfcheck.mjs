import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module, { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const moduleCache = new Map();

function resolveTsFile(base) {
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  throw new Error(`Cannot resolve TypeScript module: ${base}`);
}

function loadTsModule(relPath) {
  const absPath = relPath.startsWith('@/')
    ? resolveTsFile(path.join(SRC, relPath.slice(2)))
    : resolveTsFile(path.resolve(ROOT, relPath));
  if (moduleCache.has(absPath)) return moduleCache.get(absPath).exports;

  const source = fs.readFileSync(absPath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    fileName: absPath,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  });
  const mod = new Module(absPath);
  mod.filename = absPath;
  mod.paths = Module._nodeModulePaths(path.dirname(absPath));
  moduleCache.set(absPath, mod);
  const localRequire = (spec) => {
    if (spec.startsWith('@/')) return loadTsModule(spec);
    if (spec.startsWith('.')) return loadTsModule(path.resolve(path.dirname(absPath), spec));
    return require(spec);
  };
  new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled.outputText)(
    mod.exports,
    localRequire,
    mod,
    absPath,
    path.dirname(absPath)
  );
  return mod.exports;
}

async function run() {
  const { renderLatexDocument, parseBeamerSlides } = loadTsModule('@/lib/latex-renderer.ts');
  const { executeOpenleafAction, stripInventedScaffolding } = loadTsModule('@/lib/local-ai.ts');
  const { downloadConvertedDocument, openInOverleaf, printCompiledPdf } = loadTsModule('@/lib/exporters.ts');
  const { tokenizeLatexLine } = loadTsModule('@/components/app/LatexEditorPane.tsx');

  const tokens = tokenizeLatexLine('\\frac{a}{b} $x^2 + \\$1$ % comment');
  assert.equal(tokens[0].kind, 'command');
  assert.equal(tokens[0].text, '\\frac');
  assert.ok(tokens.some((token) => token.kind === 'math' && token.text === '$x^2 + \\$1$'));
  assert.equal(tokens.at(-1).kind, 'comment');

  const beamerTex = [
    '\\documentclass{beamer}',
    '\\title{Spectral Notes}',
    '\\subtitle{Linear Algebra}',
    '\\begin{document}',
    '\\begin{frame}',
    '\\titlepage',
    'Extra intro line.',
    '\\end{frame}',
    '\\begin{frame}{Main Result}',
    'Body equation $Ax=\\lambda x$.',
    '\\end{frame}',
    '\\end{document}',
  ].join('\n');
  const slides = parseBeamerSlides(beamerTex);
  assert.equal(slides.length, 2);
  assert.equal(slides[0].isTitleSlide, true);
  assert.equal(slides[0].title, 'Spectral Notes');
  assert.ok(slides[0].bodyHtml.includes('Extra intro line.'));

  const docHtml = renderLatexDocument([
    '\\begin{tabular}{cc}\\hline A & B \\\\ \\hline 1 & 2 \\\\ \\end{tabular}',
    '\\begin{proof}Trivial.\\end{proof}',
    '\\begin{tikzpicture}\\draw (0,0) circle (1);\\end{tikzpicture}',
  ].join('\n\n'));
  assert.match(docHtml, /<th[^>]*>A<\/th>/);
  assert.ok(docHtml.includes('mw-qed'));

  const testRes = await executeOpenleafAction({ action: 'test' });
  assert.equal(testRes.result.ok, true);
  assert.equal(testRes.provider, 'openleaf-local-fallback');

  const fmt = await executeOpenleafAction({
    action: 'formatLatex',
    latex: beamerTex,
    lineSpacing: 'Double',
    fontSize: '12pt',
    margins: 'Normal 2.54cm',
    textAlign: 'Left',
    pageNumbers: true,
  });
  assert.ok(fmt.result.includes('\\documentclass{beamer}'));

  const slidesResult = await executeOpenleafAction({
    action: 'generateSlides',
    latex: '\\section{Intro}\n\\subsection{Setup}\nText $a=b$.',
    theme: 'Madrid',
    colorPalette: 'Blue',
    length: 'extended',
    deckTitle: 'Custom Deck Title',
  });
  assert.ok(slidesResult.result.includes('\\title{Custom Deck Title}'));

  const pdfDataUrl = `data:application/pdf;base64,${Buffer.from('%PDF-1.4\nSpectral Theorem Proof', 'utf8').toString('base64')}`;
  const pdfConv = await executeOpenleafAction({
    action: 'convertToLatex',
    fileName: 'lecture.pdf',
    mimeType: 'application/pdf',
    fileDataUrl: pdfDataUrl,
    model: 'professional',
    settings: { preset: 'balanced', latexStyle: 'standard', language: 'en', title: true, toc: false, numbering: true, images: false, colours: false, diagrams: 'draw' },
  });
  assert.equal(typeof pdfConv.result, 'string');

  const captured = [];
  const originalDocument = globalThis.document;
  const originalUrl = globalThis.URL;
  const originalWindow = globalThis.window;
  globalThis.document = { body: { appendChild() {}, removeChild() {} }, createElement: () => ({ style: {}, click() {} }) };
  globalThis.URL = { createObjectURL: (blob) => { captured.push(blob); return 'blob:test'; }, revokeObjectURL() {} };
  globalThis.window = { open: () => null };
  try {
    assert.equal(printCompiledPdf('<p>Test</p>', 'Test'), false);
    downloadConvertedDocument('# Heading & <script>\n\nParagraph.', 'docx', 'My Notes');
    downloadConvertedDocument('# Heading & <script>\n\nParagraph.', 'odt', 'My Notes');
    assert.equal(captured.length, 2);
    assert.equal(openInOverleaf('\\begin{document}x\\end{document}', 'Notes'), false);
  } finally {
    globalThis.document = originalDocument;
    globalThis.URL = originalUrl;
    globalThis.window = originalWindow;
  }

  const stripped = stripInventedScaffolding(
    '\\documentclass{article}\n\\title{Mathematical Expressions}\n\\begin{document}\n\\maketitle\n\\[x^2+y^2=1\\]\n\\end{document}',
    ''
  );
  assert.ok(!stripped.includes('\\maketitle'));
  assert.ok(stripped.includes('x^2+y^2=1'));
  const { markdownToLatex, latexToMarkdown, looksLikeMarkdown } = loadTsModule('@/lib/markdown-latex.ts');
  assert.equal(looksLikeMarkdown('# 1. Intro\n\n- **Item** one'), true);
  const convertedTex = markdownToLatex('# 1. Intro\n\n- **Item** with $x^2$');
  assert.ok(convertedTex.includes('\\section{Intro}'));
  assert.ok(convertedTex.includes('\\textbf{Item}'));
  assert.ok(convertedTex.includes('$x^2$'));
  const exportedMd = latexToMarkdown('\\section{Results}\n\\textbf{Done}.');
  assert.ok(exportedMd.includes('## Results'));
  assert.ok(exportedMd.includes('**Done**'));

  const mdHtml = renderLatexDocument(
    '\\usepackage[smartEllipses,hashEnumerators]{markdown}\n\\begin{document}\n\\begin{markdown}\n## Inline\n#. First...\n\\end{markdown}\n\\markdownInput{notes.md}\n\\end{document}',
    { files: { 'notes.md': 'External **Markdown** note.' } }
  );
  assert.ok(mdHtml.includes('Inline'));
  assert.ok(mdHtml.includes('<strong>Markdown</strong>'));

  const resumeHtml = renderLatexDocument([
    '\\documentclass[10pt,a4paper]{article}',
    '\\begin{document}',
    '\\begin{center}',
    '{\\LARGE\\textbf{Jane Doe}}\\\\[5pt]',
    'City \\;\\textbar{}\\; \\href{https://github.com/example}{\\underline{GitHub}}',
    '\\end{center}',
    '{\\large\\textbf{PROJECTS}}\\vspace{2pt}',
    '\\hrule\\vspace{6pt}',
    '\\textbf{Openleaf} \\hfill 2024--2026\\\\',
    '\\begin{itemize}[leftmargin=0pt, label={}, itemsep=3pt]',
    '  \\item \\textbf{Languages:} TypeScript, Python',
    '\\end{itemize}',
    '\\end{document}',
  ].join('\n'));
  assert.ok(resumeHtml.includes('text-center'));
  assert.ok(resumeHtml.includes('Jane Doe'));
  assert.ok(!resumeHtml.includes('[5pt]'));
  assert.ok(resumeHtml.includes('href="https://github.com/example"'));
  assert.ok(resumeHtml.includes('<hr'));
  assert.ok(resumeHtml.includes('justify-between'));
  assert.ok(resumeHtml.includes('list-none'));

  console.log('ALL OPENLEAF SELF-CHECKS PASSED');
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
