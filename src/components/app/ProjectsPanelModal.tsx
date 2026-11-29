'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Copy, FileUp, FolderKanban, Plus, Search, Trash2, X } from 'lucide-react';

export type WorkspaceProject = {
  id: string;
  name: string;
  files: Record<string, string>;
  activeFile: string;
  updatedAt: string;
};

export type ProjectTemplateId = 'academic' | 'journal' | 'thesis' | 'cv' | 'markdown-hybrid' | 'blank' | 'beamer';

export const PROJECT_TEMPLATES: Record<
  ProjectTemplateId,
  { label: string; description: string; files: Record<string, string>; activeFile: string }
> = {
  academic: {
    label: 'Academic paper',
    description: 'Theorem/proof template with bibliography and TikZ',
    activeFile: 'main.tex',
    files: {
      'main.tex': String.raw`\documentclass[11pt]{article}
\usepackage{amsmath, amssymb, amsthm}
\usepackage{geometry}
\geometry{margin=1in}

\title{A short note on convergence}
\author{Openleaf Research Group}
\date{November 2026}

\begin{document}
\maketitle

\section{Overview}

We study a familiar idea from analysis: a sequence converges when its terms become arbitrarily close to a fixed value. The definition is compact, but it captures the heart of rigorous approximation.

\begin{theorem}
Let $(a_n)$ be a sequence of real numbers. If $a_n \to L$ and $b_n \to M$, then
\[
  a_n + b_n \longrightarrow L + M.
\]
\end{theorem}

\begin{proof}
Fix $\varepsilon > 0$. Choose $N_1$ and $N_2$ so that
\[
|a_n - L| < \frac{\varepsilon}{2}, \qquad |b_n - M| < \frac{\varepsilon}{2}
\]
whenever $n \geq N_1$ and $n \geq N_2$. For $n \geq \max\{N_1,N_2\}$, the triangle inequality gives
\[
|(a_n+b_n)-(L+M)| \leq |a_n-L| + |b_n-M| < \varepsilon.
\]
\end{proof}

\end{document}`,
      'references.bib': String.raw`@book{rudin,
  title     = {Principles of Mathematical Analysis},
  author    = {Rudin, Walter},
  publisher = {McGraw-Hill},
  year      = {1976}
}`,
      'sections/overview.tex': String.raw`\section{Overview}

We study a familiar idea from analysis: a sequence converges when its terms become arbitrarily close to a fixed value.`,
      'assets/diagram.tikz': String.raw`\begin{tikzpicture}
  \draw[blue] (0,0) -- (2,1) -- (4,0);
\end{tikzpicture}`,
      'README.md': '# Research notes\n\nAn open, local-first LaTeX workspace.\n',
    },
  },
  'markdown-hybrid': {
    label: 'Markdown + LaTeX',
    description: 'Uses \\usepackage[smartEllipses,hashEnumerators,hybrid]{markdown}',
    activeFile: 'main.tex',
    files: {
      'main.tex': String.raw`\documentclass[11pt]{article}
\usepackage{amsmath, amssymb}
\usepackage[smartEllipses,hashEnumerators,hybrid]{markdown}

\title{Markdown in LaTeX}
\author{Openleaf}

\begin{document}
\maketitle

\begin{markdown}
## Inline Markdown block

Write **bold**, *italic*, and \`inline code\` alongside math like $e^{i\pi} + 1 = 0$.

#. First item with hashEnumerators...
#. Second item with smart ellipses
\end{markdown}

\markdownInput{notes.md}

\end{document}`,
      'notes.md': String.raw`## External Markdown file

Included via \`\\markdownInput{notes.md}\`:

- Supports **lists** and \`code\`
- Keeps inline math $\int_0^1 x^2\,dx = \frac{1}{3}$ intact

![Sample diagram](assets/diagram.tikz "Sample TikZ figure")
`,
    },
  },
  journal: {
    label: 'Journal article',
    description: 'Two-section article with abstract and citations',
    activeFile: 'main.tex',
    files: {
      'main.tex': String.raw`\documentclass[11pt]{article}
\usepackage{amsmath, amssymb}

\title{An Efficient Method for Structured Typesetting}
\author{Openleaf Authors}
\date{November 2026}

\begin{document}
\maketitle

\begin{abstract}
We present a concise overview of structured mathematical writing and reproducible workflows.
\end{abstract}

\section{Introduction}
Prior work~\cite{rudin} established the foundational bounds.

\section{Methodology}
We evaluate $f(x) = \sum_{k=1}^{n} w_k \phi_k(x)$ over the domain.

\end{document}`,
      'references.bib': String.raw`@book{rudin,
  title     = {Principles of Mathematical Analysis},
  author    = {Rudin, Walter},
  publisher = {McGraw-Hill},
  year      = {1976}
}`,
    },
  },
  thesis: {
    label: 'Thesis chapter',
    description: 'Multi-file thesis starter with chapter includes',
    activeFile: 'main.tex',
    files: {
      'main.tex': String.raw`\documentclass[12pt]{report}
\usepackage{amsmath, amssymb, amsthm}

\title{Foundations of Approximation Theory}
\author{Graduate Candidate}
\date{2026}

\begin{document}
\maketitle

\section{Chapter 1: Preliminaries}
Let $(X, d)$ be a complete metric space.

\end{document}`,
      'chapters/intro.tex': String.raw`\section{Background}
This chapter summarizes the core definitions.`,
    },
  },
  cv: {
    label: 'CV / Résumé',
    description: 'Clean single-page academic or engineering CV',
    activeFile: 'main.tex',
    files: {
      'main.tex': String.raw`\documentclass[11pt]{article}

\title{Alex Rivera — Curriculum Vitae}
\author{alex@example.edu}
\date{Updated 2026}

\begin{document}
\maketitle

\section{Education}
\textbf{B.S. in Computer Science} — State University (2022--2026)

\section{Experience}
\begin{itemize}
  \item Research Assistant, Applied Systems Lab (2024--2026)
  \item Software Engineering Intern, Open Tools (2025)
\end{itemize}

\section{Skills}
LaTeX, TypeScript, Python, Systems Design

\end{document}`,
    },
  },
  blank: {
    label: 'Blank project',
    description: 'Minimal article preamble and README.md',
    activeFile: 'main.tex',
    files: {
      'main.tex': String.raw`\documentclass[11pt]{article}
\usepackage{amsmath, amssymb}

\title{Untitled document}
\author{Author}

\begin{document}
\maketitle

\section{Introduction}

Start writing here.

\end{document}`,
      'README.md': '# Untitled project\n',
    },
  },
  beamer: {
    label: 'Beamer slides',
    description: 'Presentation deck with title and content frames',
    activeFile: 'main.tex',
    files: {
      'main.tex': String.raw`\documentclass{beamer}
\usetheme{Madrid}

\title{Spectral Notes}
\author{Openleaf}

\begin{document}

\begin{frame}
\titlepage
\end{frame}

\begin{frame}{Key Result}
For a symmetric matrix $A$, eigenvalues are real and eigenvectors satisfy
\[
  Ax = \lambda x.
\]
\end{frame}

\end{document}`,
    },
  },
};

type ProjectsPanelModalProps = {
  open: boolean;
  projects: WorkspaceProject[];
  activeProjectId: string;
  onClose: () => void;
  onSelectProject: (id: string) => void;
  onCreateProject: (name: string, template: ProjectTemplateId) => void;
  onUploadProject: (file: File) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
};

export default function ProjectsPanelModal({
  open,
  projects,
  activeProjectId,
  onClose,
  onSelectProject,
  onCreateProject,
  onUploadProject,
  onDuplicateProject,
  onDeleteProject,
}: ProjectsPanelModalProps) {
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('new-paper');
  const [template, setTemplate] = useState<ProjectTemplateId>('academic');
  const uploadRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return projects;
    return projects.filter((p) => p.name.toLowerCase().includes(needle));
  }, [projects, query]);

  if (!open) return null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateProject(newName.trim() || 'untitled-project', template);
    setCreating(false);
    setNewName('new-paper');
    onClose();
  };

  return (
    <div className="modal-scrim" onClick={onClose}>
      <div className="new-file-modal projects-modal" role="dialog" aria-label="Projects" onClick={(e) => e.stopPropagation()}>
        <div className="new-file-head">
          <h2>Projects</h2>
          <button type="button" className="mini-icon-button" onClick={onClose} aria-label="Close projects">
            <X size={16} />
          </button>
        </div>

        {!creating ? (
          <>
            <div className="projects-toolbar">
              <div className="projects-search">
                <Search size={14} />
                <input
                  type="text"
                  placeholder="Filter projects…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Filter projects"
                />
              </div>
              <button type="button" className="secondary-button" onClick={() => uploadRef.current?.click()} title="Upload .zip or .tex">
                <FileUp size={14} /> Upload
              </button>
              <input
                ref={uploadRef}
                type="file"
                accept=".zip,.tex,.md"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    onUploadProject(f);
                    onClose();
                  }
                  e.target.value = '';
                }}
              />
              <button type="button" className="primary-button" onClick={() => setCreating(true)}>
                <Plus size={14} /> New project
              </button>
            </div>

            <div className="projects-list">
              {filtered.map((project) => {
                const isActive = project.id === activeProjectId;
                return (
                  <div key={project.id} className={`project-row ${isActive ? 'is-active' : ''}`}>
                    <button
                      type="button"
                      className="project-row-main"
                      onClick={() => {
                        onSelectProject(project.id);
                        onClose();
                      }}
                    >
                      <FolderKanban size={16} />
                      <div>
                        <strong>{project.name}</strong>
                        <span>
                          {Object.keys(project.files).length} files · Updated {new Date(project.updatedAt).toLocaleDateString()}
                        </span>
                      </div>
                    </button>
                    <div className="project-row-actions">
                      <button
                        type="button"
                        className="file-row-action-btn"
                        aria-label={`Duplicate ${project.name}`}
                        title="Duplicate"
                        onClick={() => onDuplicateProject(project.id)}
                      >
                        <Copy size={13} />
                      </button>
                      <button
                        type="button"
                        className="file-row-action-btn is-danger"
                        aria-label={`Delete ${project.name}`}
                        title="Delete"
                        onClick={() => onDeleteProject(project.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <form onSubmit={handleCreate}>
            <label htmlFor="new-project-name">Project name</label>
            <div className="new-file-input">
              <FolderKanban size={16} />
              <input
                id="new-project-name"
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </div>

            <div className="project-template-grid">
              {(Object.keys(PROJECT_TEMPLATES) as ProjectTemplateId[]).map((id) => {
                const tpl = PROJECT_TEMPLATES[id];
                return (
                  <button
                    key={id}
                    type="button"
                    className={`project-template-card ${template === id ? 'is-selected' : ''}`}
                    onClick={() => setTemplate(id)}
                  >
                    <strong>{tpl.label}</strong>
                    <span>{tpl.description}</span>
                  </button>
                );
              })}
            </div>

            <div className="new-file-actions">
              <button type="button" className="secondary-button" onClick={() => setCreating(false)}>
                Back
              </button>
              <button type="submit" className="primary-button">
                <Plus size={14} /> Create project
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
