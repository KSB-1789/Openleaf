'use client';

import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Archive,
  ArrowDownToLine,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Circle,
  Code2,
  Copy,
  Download,
  FileCode2,
  FileText,
  FileUp,
  Folder,
  FolderKanban,
  FolderOpen,
  GitBranch,
  History,
  Info,
  Layers3,
  Menu,
  PanelLeft,
  PanelRight,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Share2,
  TerminalSquare,
  Trash2,
  X,
} from 'lucide-react';
import ExportPopover from '@/components/app/ExportPopover';
import InsertPopover from '@/components/app/InsertPopover';
import ProjectsPanelModal, {
  PROJECT_TEMPLATES,
  type ProjectTemplateId,
  type WorkspaceProject,
} from '@/components/app/ProjectsPanelModal';
import SaveLocationPopover, { type SignedInUser, type SyncState } from '@/components/app/SaveLocationPopover';
import ThemeToggleButton from '@/components/ThemeToggleButton';
import { copyTextToClipboard, downloadCompiledPdf, downloadConvertedDocument, downloadFile } from '@/lib/exporters';
import { renderLatexDocument } from '@/lib/latex-renderer';
import { latexToMarkdown, looksLikeMarkdown, markdownToLatex, renderMarkdownToHtml } from '@/lib/markdown-latex';
import { createZipBlob, extractZipTextFiles } from '@/lib/zip';
import type { LatexThemeStyle } from '@/types/mathwrite';

const INITIAL_FILES = PROJECT_TEMPLATES.academic.files;

type CompileState = 'idle' | 'compiling' | 'success' | 'error';
type ViewMode = 'split' | 'code' | 'pdf';
type ScreenView = 'projects' | 'editor';

type FileRow = {
  path: string;
  label: string;
  kind: 'file' | 'folder';
  depth: number;
  icon?: 'tex' | 'bib' | 'tikz' | 'md';
};

type SyncSnapshot = {
  files: Record<string, string>;
  activeFile: string;
  projectName: string;
};

type HistoryEntry = {
  id: string;
  label: string;
  savedAt: string;
  projectName: string;
  activeFile: string;
  files: Record<string, string>;
};

type LogEntry = {
  time: string;
  level: 'ok' | 'info' | 'err';
  text: string;
};

const FILE_PRIORITY = ['main.tex', 'references.bib', 'sections/overview.tex', 'assets/diagram.tikz', 'README.md'];
const ZOOM_LEVELS = [75, 90, 100, 115, 125] as const;
const HISTORY_STORAGE_KEY = 'openleaf-history:v1';
const PROJECTS_STORAGE_KEY = 'openleaf-projects:v1';

function nowTimeLabel(): string {
  return new Date().toTimeString().slice(0, 8);
}

function iconForPath(path: string): FileRow['icon'] {
  if (path.endsWith('.bib')) return 'bib';
  if (path.endsWith('.tikz')) return 'tikz';
  if (path.endsWith('.md')) return 'md';
  return 'tex';
}

function buildFileRows(fileMap: Record<string, string>, query: string): FileRow[] {
  const needle = query.trim().toLowerCase();
  const orderedPaths = [
    ...FILE_PRIORITY.filter((path) => path in fileMap),
    ...Object.keys(fileMap).filter((path) => !FILE_PRIORITY.includes(path)).sort(),
  ].filter((path) => {
    if (!needle) return true;
    return path.toLowerCase().includes(needle) || (fileMap[path] ?? '').toLowerCase().includes(needle);
  });

  const rows: FileRow[] = [];
  const seen = new Set<string>();

  orderedPaths.forEach((path) => {
    const parts = path.split('/');
    for (let depth = 0; depth < parts.length - 1; depth += 1) {
      const folderPath = parts.slice(0, depth + 1).join('/');
      if (!seen.has(folderPath)) {
        seen.add(folderPath);
        rows.push({ path: folderPath, label: parts[depth], kind: 'folder', depth });
      }
    }
    if (!seen.has(path)) {
      seen.add(path);
      rows.push({ path, label: parts[parts.length - 1], kind: 'file', depth: parts.length - 1, icon: iconForPath(path) });
    }
  });
  return rows;
}

function highlightLatex(line: string) {
  return line.split(/(\\[a-zA-Z]+|%.*$|[{}[\]])/g).map((part, index) => {
    if (part.startsWith('%')) return <span className="code-comment" key={index}>{part}</span>;
    if (part.startsWith('\\')) return <span className="code-command" key={index}>{part}</span>;
    if (/^[{}[\]]$/.test(part)) return <span className="code-brace" key={index}>{part}</span>;
    return <React.Fragment key={index}>{part}</React.Fragment>;
  });
}

function fileIcon(row: FileRow) {
  if (row.kind === 'folder') return <Folder className="workspace-file-icon workspace-folder-icon" />;
  if (row.icon === 'bib') return <Archive className="workspace-file-icon workspace-bib-icon" />;
  if (row.icon === 'tikz') return <Layers3 className="workspace-file-icon workspace-tikz-icon" />;
  if (row.icon === 'md') return <FileText className="workspace-file-icon workspace-md-icon" />;
  return <FileCode2 className="workspace-file-icon workspace-tex-icon" />;
}

function balancedBraces(source: string) {
  let depth = 0;
  for (let index = 0; index < source.length; index += 1) {
    if (source[index] === '\\') {
      index += 1;
      continue;
    }
    if (source[index] === '{') depth += 1;
    if (source[index] === '}') depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
}

export default function OpenleafWorkspacePage() {
  const [screenView, setScreenView] = useState<ScreenView>('projects');
  const [projects, setProjects] = useState<WorkspaceProject[]>([
    {
      id: 'research-notes',
      name: 'research-notes',
      files: INITIAL_FILES,
      activeFile: 'main.tex',
      updatedAt: new Date().toISOString(),
    },
  ]);
  const [activeProjectId, setActiveProjectId] = useState('research-notes');
  const [projectFilter, setProjectFilter] = useState('');
  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState('new-paper');
  const [newProjectTemplate, setNewProjectTemplate] = useState<ProjectTemplateId>('academic');
  const [projectsModalOpen, setProjectsModalOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ kind: 'project' | 'file'; id: string; label: string } | null>(null);

  const [files, setFiles] = useState(INITIAL_FILES);
  const [activeFile, setActiveFile] = useState('main.tex');
  const [openTabs, setOpenTabs] = useState<string[]>(['main.tex']);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ sections: true, assets: true });
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [compileState, setCompileState] = useState<CompileState>('idle');
  const [compileTarget, setCompileTarget] = useState<'main' | 'current'>('main');
  const [lastCompiled, setLastCompiled] = useState('not yet');
  const [editorPercent, setEditorPercent] = useState(52);
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [projectName, setProjectName] = useState('research-notes');
  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFileName, setNewFileName] = useState('notes.tex');
  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>([]);
  const [latexStyle, setLatexStyle] = useState<LatexThemeStyle>('tagged');
  const [editorFontSize, setEditorFontSize] = useState<12 | 13 | 14>(13);
  const [autoCompile, setAutoCompile] = useState(false);
  const [pasteMarkdownAsLatex, setPasteMarkdownAsLatex] = useState(true);
  const [zoomPercent, setZoomPercent] = useState<(typeof ZOOM_LEVELS)[number]>(100);
  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 });
  const [renderLogs, setRenderLogs] = useState<LogEntry[]>([
    { time: 'ready', level: 'info', text: 'Workspace ready' },
    { time: 'ready', level: 'info', text: 'KaTeX 0.16 preview ready' },
  ]);

  const [storageReady, setStorageReady] = useState(false);
  const [signedInUser, setSignedInUser] = useState<SignedInUser | null>(null);
  const [syncState, setSyncState] = useState<SyncState>('local');
  const [remoteLoaded, setRemoteLoaded] = useState(false);
  const [syncConflict, setSyncConflict] = useState<SyncSnapshot | null>(null);

  const workspaceRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const highlightRef = useRef<HTMLPreElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const projectUploadInputRef = useRef<HTMLInputElement>(null);
  const resizingRef = useRef(false);
  const syncRevisionRef = useRef(0);
  const remoteLoadStartedRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const currentSource = files[activeFile] ?? '';
  const lines = useMemo(() => currentSource.split('\n'), [currentSource]);
  const mainSource = files['main.tex'] ?? PROJECT_TEMPLATES.academic.files['main.tex'];
  const compiledFile = compileTarget === 'current' ? activeFile : ('main.tex' in files ? 'main.tex' : activeFile);
  const compiledSource = files[compiledFile] ?? currentSource;
  const deferredCompiledSource = useDeferredValue(compiledSource);
  const deferredFiles = useDeferredValue(files);
  const isViewingMarkdown = compiledFile.endsWith('.md');
  const previewHtml = useMemo(
    () =>
      isViewingMarkdown
        ? `<article class="latex-compiled-doc">${renderMarkdownToHtml(deferredCompiledSource)}</article>`
        : renderLatexDocument(deferredCompiledSource, { latexStyle, files: deferredFiles }),
    [deferredCompiledSource, deferredFiles, isViewingMarkdown, latexStyle]
  );
  const fileRows = useMemo(() => buildFileRows(files, searchQuery), [files, searchQuery]);
  const highlightedLines = useMemo(
    () =>
      lines.map((line, index) => (
        <React.Fragment key={index}>
          {highlightLatex(line)}
          {index < lines.length - 1 ? '\n' : ''}
        </React.Fragment>
      )),
    [lines]
  );
  const filteredProjects = useMemo(() => {
    const needle = projectFilter.trim().toLowerCase();
    if (!needle) return projects;
    return projects.filter((p) => p.name.toLowerCase().includes(needle));
  }, [projects, projectFilter]);
  const sourceIsValid = useMemo(() => balancedBraces(currentSource), [currentSource]);
  const hasUnsavedChanges = compileState === 'idle' || compileState === 'error';

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2600);
  }, []);

  useEffect(() => {
    document.title = screenView === 'projects' ? 'Projects · Openleaf' : `${projectName} · Openleaf`;
  }, [projectName, screenView]);

  useEffect(() => {
    if (window.innerWidth <= 900) {
      setViewMode('code');
    }
  }, []);

  useEffect(() => {
    let loadedProjects: WorkspaceProject[] | null = null;
    let initialProjectId = 'research-notes';
    try {
      const storedProjects = window.localStorage.getItem(PROJECTS_STORAGE_KEY);
      if (storedProjects) {
        const parsed = JSON.parse(storedProjects) as { activeProjectId?: string; projects?: WorkspaceProject[] };
        if (Array.isArray(parsed.projects) && parsed.projects.length > 0) {
          loadedProjects = parsed.projects;
          initialProjectId = parsed.activeProjectId || parsed.projects[0].id;
        }
      } else {
        const legacy = window.localStorage.getItem('openleaf-workspace:v1');
        if (legacy) {
          const parsed = JSON.parse(legacy) as { files?: Record<string, string>; activeFile?: string; projectName?: string };
          if (parsed.files && typeof parsed.files === 'object') {
            loadedProjects = [
              {
                id: 'research-notes',
                name: parsed.projectName || 'research-notes',
                files: parsed.files,
                activeFile: parsed.activeFile && parsed.activeFile in parsed.files ? parsed.activeFile : 'main.tex',
                updatedAt: new Date().toISOString(),
              },
            ];
          }
        }
      }
      const storedHistory = window.localStorage.getItem(HISTORY_STORAGE_KEY);
      if (storedHistory) {
        const parsedHistory = JSON.parse(storedHistory) as HistoryEntry[];
        if (Array.isArray(parsedHistory)) setHistoryEntries(parsedHistory);
      }
    } catch {
      try { window.localStorage.removeItem(PROJECTS_STORAGE_KEY); } catch { /* Storage unavailable */ }
    }

    const urlProject = new URLSearchParams(window.location.search).get('project');
    if (loadedProjects && loadedProjects.length > 0) {
      setProjects(loadedProjects);
      const target = (urlProject ? loadedProjects.find((p) => p.id === urlProject) : null)
        ?? loadedProjects.find((p) => p.id === initialProjectId)
        ?? loadedProjects[0];
      setActiveProjectId(target.id);
      setProjectName(target.name);
      setFiles(target.files);
      const validActive = target.activeFile in target.files ? target.activeFile : Object.keys(target.files)[0] || 'main.tex';
      setActiveFile(validActive);
      setOpenTabs([validActive]);
      if (urlProject && loadedProjects.some((p) => p.id === urlProject)) {
        setScreenView('editor');
      }
    } else if (urlProject === 'research-notes') {
      setScreenView('editor');
    }
    setStorageReady(true);
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    const timer = window.setTimeout(() => {
      setProjects((prev) => {
        const updatedAt = new Date().toISOString();
        const exists = prev.some((p) => p.id === activeProjectId);
        const nextList = exists
          ? prev.map((p) => (p.id === activeProjectId ? { ...p, name: projectName, files, activeFile, updatedAt } : p))
          : [{ id: activeProjectId, name: projectName, files, activeFile, updatedAt }, ...prev];
        try {
          window.localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify({ activeProjectId, projects: nextList }));
          window.localStorage.setItem('openleaf-workspace:v1', JSON.stringify({ files, activeFile, projectName }));
        } catch {
          notify('Browser storage is full; download a .zip backup.');
        }
        return nextList;
      });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [files, activeFile, projectName, activeProjectId, storageReady, notify]);

  useEffect(() => {
    if (!storageReady) return;
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(historyEntries.slice(0, 20)));
    } catch {
      /* ignore */
    }
  }, [historyEntries, storageReady]);

  useEffect(() => {
    fetch('/api/auth/session', { cache: 'no-store' })
      .then(async (response) => {
        const contentType = response.headers.get('content-type') || '';
        if (!response.ok || !contentType.includes('application/json')) return null;
        const data = (await response.json()) as { user?: SignedInUser | null };
        return data.user || null;
      })
      .then((user) => setSignedInUser(user))
      .catch(() => setSignedInUser(null));
  }, []);

  useEffect(() => {
    if (!storageReady || !signedInUser || remoteLoaded || remoteLoadStartedRef.current) return;
    remoteLoadStartedRef.current = true;
    fetch('/api/projects', { cache: 'no-store' })
      .then(async (response) => {
        const contentType = response.headers.get('content-type') || '';
        if (!response.ok || !contentType.includes('application/json')) return null;
        return (await response.json()) as { projects?: Array<{ files?: Record<string, string>; activeFile?: string; projectName?: string }> };
      })
      .then((data) => {
        const latest = data?.projects?.[0];
        if (latest?.files && Object.keys(latest.files).length > 0) {
          const remoteSnapshot: SyncSnapshot = {
            files: latest.files,
            activeFile: latest.activeFile || 'main.tex',
            projectName: latest.projectName || 'untitled-project',
          };
          const localIsDefault = projectName === 'research-notes'
            && activeFile === 'main.tex'
            && JSON.stringify(files) === JSON.stringify(INITIAL_FILES);
          const localMatchesRemote = projectName === remoteSnapshot.projectName
            && activeFile === remoteSnapshot.activeFile
            && JSON.stringify(files) === JSON.stringify(remoteSnapshot.files);
          if (localIsDefault || localMatchesRemote) {
            setFiles(remoteSnapshot.files);
            setActiveFile(remoteSnapshot.activeFile);
            setOpenTabs([remoteSnapshot.activeFile]);
            setProjectName(remoteSnapshot.projectName);
            notify('Loaded your latest synced project');
          } else {
            setSyncConflict(remoteSnapshot);
            notify('A synced project was found; choose which copy to keep');
          }
        }
        setRemoteLoaded(true);
      })
      .catch(() => setRemoteLoaded(true));
  }, [activeFile, files, notify, projectName, remoteLoaded, signedInUser, storageReady]);

  useEffect(() => {
    if (!storageReady || !signedInUser || !remoteLoaded || syncConflict) return;
    const revision = syncRevisionRef.current + 1;
    syncRevisionRef.current = revision;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSyncState('syncing');
      fetch('/api/projects', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ projectId: activeProjectId, projectName, files, activeFile }),
        signal: controller.signal,
      })
        .then((response) => {
          if (!response.ok) throw new Error('sync failed');
          if (syncRevisionRef.current === revision) setSyncState('synced');
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          if (syncRevisionRef.current === revision) setSyncState('error');
        });
    }, 700);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [activeFile, activeProjectId, files, projectName, remoteLoaded, signedInUser, storageReady, syncConflict]);

  useEffect(() => {
    const move = (event: PointerEvent) => {
      if (!resizingRef.current || !workspaceRef.current) return;
      const bounds = workspaceRef.current.getBoundingClientRect();
      const percent = ((event.clientX - bounds.left) / bounds.width) * 100;
      setEditorPercent(Math.max(32, Math.min(68, percent)));
    };
    const stop = () => { resizingRef.current = false; };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
    };
  }, []);

  const recordCheckpoint = useCallback((label: string, snapshotFiles: Record<string, string>) => {
    const entry: HistoryEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      label,
      savedAt: nowTimeLabel(),
      projectName,
      activeFile,
      files: { ...snapshotFiles },
    };
    setHistoryEntries((prev) => [entry, ...prev].slice(0, 20));
  }, [activeFile, projectName]);

  const compile = useCallback(() => {
    setCompileState('compiling');
    const startedAt = nowTimeLabel();
    setRenderLogs([
      { time: startedAt, level: 'info', text: `Compiling ${compiledFile}` },
      { time: startedAt, level: 'info', text: 'Checking braces and math blocks' },
    ]);
    window.setTimeout(() => {
      const finishedAt = nowTimeLabel();
      if (!balancedBraces(compiledSource)) {
        setCompileState('error');
        setRenderLogs((prev) => [
          { time: finishedAt, level: 'err', text: `Unbalanced braces in ${compiledFile}` },
          ...prev,
        ]);
        notify(`Render failed · check braces in ${compiledFile}`);
        return;
      }
      setCompileState('success');
      setLastCompiled(finishedAt);
      setRenderLogs((prev) => [
        { time: finishedAt, level: 'ok', text: `Compiled ${compiledFile}` },
        ...prev,
      ]);
      recordCheckpoint(`Compile ${compiledFile}`, files);
      notify(`Compiled ${compiledFile}`);
    }, 260);
  }, [compiledFile, compiledSource, files, notify, recordCheckpoint]);

  useEffect(() => {
    if (!autoCompile || !storageReady) return;
    const timer = window.setTimeout(() => {
      if (balancedBraces(files['main.tex'] ?? '')) {
        setCompileState('success');
        setLastCompiled(nowTimeLabel());
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [autoCompile, files, storageReady]);

  useEffect(() => {
    if (screenView !== 'editor') return;
    const handleShortcut = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        compile();
      }
      if (event.key.toLowerCase() === 'p') {
        event.preventDefault();
        setLeftOpen(true);
        requestAnimationFrame(() => searchInputRef.current?.focus());
      }
      if (event.key.toLowerCase() === 's') {
        event.preventDefault();
        downloadFile(mainSource, `${projectName}.tex`, 'application/x-tex;charset=utf-8');
        notify('Downloaded .tex source');
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [compile, mainSource, notify, projectName, screenView]);

  const openProjectInEditor = (id: string) => {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    setActiveProjectId(target.id);
    setProjectName(target.name);
    setFiles(target.files);
    const nextActive = target.activeFile in target.files ? target.activeFile : Object.keys(target.files)[0] || 'main.tex';
    setActiveFile(nextActive);
    setOpenTabs([nextActive]);
    setCompileState('idle');
    setScreenView('editor');
    window.history.replaceState(null, '', `/app?project=${encodeURIComponent(target.id)}`);
  };

  const backToProjects = () => {
    setLeftOpen(false);
    setMobileInspectorOpen(false);
    setScreenView('projects');
    window.history.replaceState(null, '', '/app');
  };

  const createProject = (name: string, templateId: ProjectTemplateId) => {
    const tpl = PROJECT_TEMPLATES[templateId];
    const id = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project'}-${Date.now().toString(36)}`;
    const nextProject: WorkspaceProject = {
      id,
      name,
      files: { ...tpl.files },
      activeFile: tpl.activeFile,
      updatedAt: new Date().toISOString(),
    };
    setProjects((prev) => [nextProject, ...prev]);
    setActiveProjectId(id);
    setProjectName(name);
    setFiles(nextProject.files);
    setActiveFile(tpl.activeFile);
    setOpenTabs([tpl.activeFile]);
    setCompileState('idle');
    setScreenView('editor');
    window.history.replaceState(null, '', `/app?project=${encodeURIComponent(id)}`);
    notify(`Created ${name}`);
  };

  const duplicateProject = (id: string) => {
    const source = projects.find((p) => p.id === id);
    if (!source) return;
    const copyId = `${source.id}-copy-${Date.now().toString(36)}`;
    const copyName = `${source.name}-copy`;
    const copy: WorkspaceProject = {
      id: copyId,
      name: copyName,
      files: { ...source.files },
      activeFile: source.activeFile,
      updatedAt: new Date().toISOString(),
    };
    setProjects((prev) => [copy, ...prev]);
    notify(`Duplicated ${source.name}`);
  };

  const deleteProject = (id: string) => {
    const remaining = projects.filter((p) => p.id !== id);
    if (remaining.length === 0) {
      const fresh: WorkspaceProject = {
        id: `untitled-${Date.now().toString(36)}`,
        name: 'untitled-project',
        files: { ...PROJECT_TEMPLATES.blank.files },
        activeFile: 'main.tex',
        updatedAt: new Date().toISOString(),
      };
      setProjects([fresh]);
      setActiveProjectId(fresh.id);
      setProjectName(fresh.name);
      setFiles(fresh.files);
      setActiveFile(fresh.activeFile);
      setOpenTabs([fresh.activeFile]);
      notify('Project deleted · started fresh project');
      return;
    }
    setProjects(remaining);
    if (activeProjectId === id && remaining[0]) {
      const next = remaining[0];
      setActiveProjectId(next.id);
      setProjectName(next.name);
      setFiles(next.files);
      setActiveFile(next.activeFile);
      setOpenTabs([next.activeFile]);
    }
    notify('Deleted project');
  };

  const handleUploadProjectFile = async (file: File) => {
    try {
      const baseName = file.name.replace(/\.(zip|tex|md)$/i, '') || 'imported-project';
      let importedFiles: Record<string, string> = {};
      if (file.name.toLowerCase().endsWith('.zip')) {
        importedFiles = await extractZipTextFiles(await file.arrayBuffer());
        if (Object.keys(importedFiles).length === 0) {
          notify('No .tex, .bib, or .md files found in that .zip');
          return;
        }
      } else {
        const text = await file.text();
        const targetPath = file.name.toLowerCase().endsWith('.md') ? file.name : 'main.tex';
        importedFiles = { [targetPath]: text };
      }
      const nextActive = 'main.tex' in importedFiles ? 'main.tex' : Object.keys(importedFiles)[0];
      const id = `${baseName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project'}-${Date.now().toString(36)}`;
      const nextProject: WorkspaceProject = {
        id,
        name: baseName,
        files: importedFiles,
        activeFile: nextActive,
        updatedAt: new Date().toISOString(),
      };
      setProjects((prev) => [nextProject, ...prev]);
      setActiveProjectId(id);
      setProjectName(baseName);
      setFiles(importedFiles);
      setActiveFile(nextActive);
      setOpenTabs([nextActive]);
      setCompileState('idle');
      setScreenView('editor');
      window.history.replaceState(null, '', `/app?project=${encodeURIComponent(id)}`);
      notify(`Imported ${baseName} (${Object.keys(importedFiles).length} files)`);
    } catch {
      notify('Could not read that archive');
    }
  };

  const selectFile = (filePath: string) => {
    setActiveFile(filePath);
    setOpenTabs((prev) => (prev.includes(filePath) ? prev : [...prev, filePath]));
    setLeftOpen(false);
  };

  const closeTab = (filePath: string) => {
    setOpenTabs((prev) => {
      const next = prev.filter((item) => item !== filePath);
      if (next.length === 0) return ['main.tex'];
      if (activeFile === filePath) setActiveFile(next[next.length - 1]);
      return next;
    });
  };

  const updateSource = (next: string) => {
    setFiles((previous) => ({ ...previous, [activeFile]: next }));
    setCompileState('idle');
  };

  const updateCursorPosition = () => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const before = textarea.value.slice(0, textarea.selectionStart);
    const split = before.split('\n');
    setCursorPos({ line: split.length, col: split[split.length - 1].length + 1 });
  };

  const insertAtCursor = (snippet: string) => {
    const textarea = textareaRef.current;
    if (!textarea) {
      updateSource(`${currentSource}\n${snippet}`);
      return;
    }
    const start = textarea.selectionStart ?? currentSource.length;
    const end = textarea.selectionEnd ?? currentSource.length;
    updateSource(`${currentSource.slice(0, start)}${snippet}${currentSource.slice(end)}`);
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.selectionStart = start + snippet.length;
      textarea.selectionEnd = start + snippet.length;
      updateCursorPosition();
    });
  };

  const syncEditorScroll = () => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    if (gutterRef.current) gutterRef.current.scrollTop = textarea.scrollTop;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = textarea.scrollTop;
      highlightRef.current.scrollLeft = textarea.scrollLeft;
    }
  };

  const copySource = async () => {
    notify((await copyTextToClipboard(currentSource)) ? 'Source copied to clipboard' : 'Could not copy source');
  };

  const copyShareLink = async () => {
    const shareUrl = typeof window === 'undefined' ? '' : window.location.href;
    notify((await copyTextToClipboard(shareUrl)) ? 'Link copied' : 'Could not copy link');
  };

  const downloadTex = () => {
    downloadFile(mainSource, `${projectName}.tex`, 'application/x-tex;charset=utf-8');
    notify('Downloaded .tex source');
  };

  const downloadMd = () => {
    const md = isViewingMarkdown ? currentSource : latexToMarkdown(mainSource);
    downloadFile(md, `${projectName}.md`, 'text/plain;charset=utf-8');
    notify('Exported .md file');
  };

  const downloadZip = () => {
    const zipBlob = createZipBlob(files);
    downloadFile(zipBlob, `${projectName}.zip`, 'application/zip');
    notify(`Downloaded ${projectName}.zip`);
  };

  const downloadPdf = async () => {
    notify('Preparing PDF…');
    const ok = await downloadCompiledPdf(previewHtml, projectName);
    if (ok) notify('Downloaded compiled PDF');
  };

  const downloadWord = () => {
    const md = isViewingMarkdown ? currentSource : latexToMarkdown(mainSource);
    downloadConvertedDocument(md, 'docx', projectName);
    notify(`Exported ${projectName}.docx`);
  };

  const addFile = (event: React.FormEvent) => {
    event.preventDefault();
    const normalized = newFileName.trim().replace(/^\/+/, '') || 'notes.tex';
    setFiles((previous) => ({ ...previous, [normalized]: previous[normalized] ?? '' }));
    selectFile(normalized);
    setNewFileOpen(false);
    setNewFileName('notes.tex');
    notify(`Created ${normalized}`);
  };

  const handleRenameSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!renameTarget) return;
    const nextPath = renameValue.trim().replace(/^\/+/, '');
    if (!nextPath || nextPath === renameTarget) {
      setRenameTarget(null);
      return;
    }
    setFiles((prev) => {
      const copy = { ...prev };
      copy[nextPath] = copy[renameTarget] ?? '';
      delete copy[renameTarget];
      return copy;
    });
    setOpenTabs((prev) => prev.map((t) => (t === renameTarget ? nextPath : t)));
    if (activeFile === renameTarget) setActiveFile(nextPath);
    setRenameTarget(null);
    notify(`Renamed to ${nextPath}`);
  };

  const deleteFile = (filePath: string) => {
    if (filePath === 'main.tex') {
      notify('main.tex cannot be deleted');
      return;
    }
    setFiles((prev) => {
      const copy = { ...prev };
      delete copy[filePath];
      return copy;
    });
    closeTab(filePath);
    notify(`Deleted ${filePath}`);
  };

  const handleUploadFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? []);
    if (selected.length === 0) return;
    const added: Record<string, string> = {};
    for (const file of selected) {
      if (file.name.toLowerCase().endsWith('.zip')) {
        try {
          const extracted = await extractZipTextFiles(await file.arrayBuffer());
          Object.assign(added, extracted);
        } catch {
          notify(`Could not read ${file.name}`);
        }
      } else {
        added[file.name] = await file.text();
      }
    }
    const keys = Object.keys(added);
    if (keys.length > 0) {
      setFiles((prev) => ({ ...prev, ...added }));
      selectFile('main.tex' in added ? 'main.tex' : keys[0]);
      notify(`Imported ${keys.length} file${keys.length > 1 ? 's' : ''}`);
    }
    event.target.value = '';
  };

  const cycleZoom = () => {
    const idx = ZOOM_LEVELS.indexOf(zoomPercent);
    setZoomPercent(ZOOM_LEVELS[(idx + 1) % ZOOM_LEVELS.length]);
  };

  const handleSignOut = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      /* ignore */
    }
    remoteLoadStartedRef.current = false;
    setSignedInUser(null);
    setRemoteLoaded(false);
    setSyncConflict(null);
    setSyncState('local');
    notify('Signed out');
  };

  const requestDeleteProject = (id: string) => {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    setConfirmDelete({ kind: 'project', id, label: target.name });
  };

  const requestDeleteFile = (filePath: string) => {
    if (filePath === 'main.tex') {
      notify('main.tex cannot be deleted');
      return;
    }
    setConfirmDelete({ kind: 'file', id: filePath, label: filePath });
  };

  const executeConfirmDelete = () => {
    if (!confirmDelete) return;
    if (confirmDelete.kind === 'project') {
      deleteProject(confirmDelete.id);
    } else {
      deleteFile(confirmDelete.id);
    }
    setConfirmDelete(null);
  };

  const compileLabel = compileState === 'compiling' ? 'Compiling' : compileState === 'success' ? 'Recompile' : 'Compile';

  if (screenView === 'projects') {
    return (
      <div className="projects-dashboard-shell">
        <header className="suite-topnav">
          <Link href="/" className="suite-brand-link">
            <span className="workspace-mark" aria-hidden="true"><span>∕</span><span>∕</span><span>∕</span></span>
            <span className="workspace-brand">Open<span>leaf</span></span>
          </Link>
          <nav className="suite-nav-links" aria-label="Openleaf navigation">
            <Link href="/app" className="suite-nav-pill is-active">Projects</Link>
            <Link href="/app/tools" className="suite-nav-pill">Tools</Link>
            <Link href="/app/slides" className="suite-nav-pill">Slides</Link>
            <Link href="/app/settings" className="suite-nav-pill">Settings</Link>
            <Link href="/app/help" className="suite-nav-pill">Help</Link>
            <ThemeToggleButton />
          </nav>
        </header>

        <main id="main-content" className="projects-dashboard-main">
          <div className="projects-dashboard-head">
            <div>
              <h1>Your projects</h1>
              <p>Create, upload, and open LaTeX projects stored locally in your browser.</p>
            </div>
            <div className="dashboard-head-actions">
              <button type="button" className="secondary-button" onClick={() => projectUploadInputRef.current?.click()}>
                <FileUp size={15} /> Upload .zip / .tex
              </button>
              <input
                ref={projectUploadInputRef}
                type="file"
                accept=".zip,.tex,.md"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadProjectFile(f);
                  e.target.value = '';
                }}
              />
              <button type="button" className="primary-button" onClick={() => setNewProjectModalOpen(true)}>
                <Plus size={15} /> New project
              </button>
            </div>
          </div>

          <div className="projects-dashboard-bar">
            <div className="projects-search">
              <Search size={15} />
              <input
                type="text"
                placeholder="Search projects…"
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                aria-label="Search projects"
              />
            </div>
          </div>

          <div className="projects-dashboard-list">
            {filteredProjects.map((project) => (
              <div key={project.id} className="dashboard-project-row">
                <button
                  type="button"
                  className="dashboard-project-open"
                  onClick={() => openProjectInEditor(project.id)}
                >
                  <FolderKanban size={18} />
                  <div>
                    <strong>{project.name}</strong>
                    <span>
                      {Object.keys(project.files).length} files · Updated {new Date(project.updatedAt).toLocaleDateString()}
                    </span>
                  </div>
                </button>
                <div className="dashboard-project-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => openProjectInEditor(project.id)}
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    className="mini-icon-button"
                    aria-label={`Download ${project.name} as zip`}
                    title="Download .zip"
                    onClick={() => {
                      downloadFile(createZipBlob(project.files), `${project.name}.zip`, 'application/zip');
                      notify(`Downloaded ${project.name}.zip`);
                    }}
                  >
                    <Download size={15} />
                  </button>
                  <button
                    type="button"
                    className="mini-icon-button"
                    aria-label={`Duplicate ${project.name}`}
                    title="Duplicate"
                    onClick={() => duplicateProject(project.id)}
                  >
                    <Copy size={15} />
                  </button>
                  <button
                    type="button"
                    className="mini-icon-button"
                    aria-label={`Delete ${project.name}`}
                    title="Delete"
                    onClick={() => requestDeleteProject(project.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </main>

        {toast && <div className="workspace-toast" role="status"><Check size={14} /> {toast}</div>}

        {confirmDelete && (
          <div className="modal-scrim" onClick={() => setConfirmDelete(null)}>
            <div className="new-file-modal" role="alertdialog" aria-label="Confirm deletion" onClick={(e) => e.stopPropagation()}>
              <div className="new-file-head">
                <h2>{confirmDelete.kind === 'project' ? 'Delete project' : 'Delete file'}</h2>
                <button type="button" className="mini-icon-button" onClick={() => setConfirmDelete(null)} aria-label="Close">
                  <X size={16} />
                </button>
              </div>
              <p>
                Are you sure you want to delete <code>{confirmDelete.label}</code>? This cannot be undone.
              </p>
              <div className="new-file-actions">
                <button type="button" className="secondary-button" onClick={() => setConfirmDelete(null)}>Cancel</button>
                <button type="button" className="danger-button" onClick={executeConfirmDelete}>
                  <Trash2 size={14} /> Delete
                </button>
              </div>
            </div>
          </div>
        )}

        {newProjectModalOpen && (
          <div className="modal-scrim" onClick={() => setNewProjectModalOpen(false)}>
            <form
              className="new-file-modal projects-modal"
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                e.preventDefault();
                createProject(newProjectName.trim() || 'untitled-project', newProjectTemplate);
                setNewProjectModalOpen(false);
                setNewProjectName('new-paper');
              }}
            >
              <div className="new-file-head">
                <h2>New project</h2>
                <button type="button" className="mini-icon-button" onClick={() => setNewProjectModalOpen(false)} aria-label="Close">
                  <X size={16} />
                </button>
              </div>
              <label htmlFor="dashboard-new-project">Project name</label>
              <div className="new-file-input">
                <FolderKanban size={16} />
                <input
                  id="dashboard-new-project"
                  autoFocus
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                />
              </div>
              <div className="project-template-grid">
                {(Object.keys(PROJECT_TEMPLATES) as ProjectTemplateId[]).map((id) => {
                  const tpl = PROJECT_TEMPLATES[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`project-template-card ${newProjectTemplate === id ? 'is-selected' : ''}`}
                      onClick={() => setNewProjectTemplate(id)}
                    >
                      <strong>{tpl.label}</strong>
                      <span>{tpl.description}</span>
                    </button>
                  );
                })}
              </div>
              <div className="new-file-actions">
                <button type="button" className="secondary-button" onClick={() => setNewProjectModalOpen(false)}>Cancel</button>
                <button type="submit" className="primary-button"><Plus size={14} /> Create project</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="workspace-app">
      <header className="workspace-topbar">
        <div className="workspace-brand-block">
          <button type="button" className="mobile-icon-button" onClick={() => setLeftOpen(true)} aria-label="Open project files">
            <Menu size={18} />
          </button>
          <button type="button" className="ghost-action projects-back-btn" onClick={backToProjects}>
            <ArrowLeft size={14} /> <span>Projects</span>
          </button>
          <div className="workspace-divider" />
          <div className="workspace-project-title">
            <input value={projectName} onChange={(event) => setProjectName(event.target.value)} aria-label="Project name" />
            <SaveLocationPopover
              projectName={projectName}
              files={files}
              signedInUser={signedInUser}
              syncState={syncState}
              onDownloadZip={downloadZip}
              onSignOut={handleSignOut}
              onNotify={notify}
            />
          </div>
        </div>

        <nav className="workspace-topnav" aria-label="Workspace navigation">
          <button type="button" className={!projectsModalOpen && !historyOpen && !settingsOpen ? 'workspace-topnav-active' : ''} onClick={() => { setProjectsModalOpen(false); setHistoryOpen(false); setSettingsOpen(false); }}>
            <Code2 size={15} /> Editor
          </button>
          <button type="button" className={historyOpen ? 'workspace-topnav-active' : ''} onClick={() => setHistoryOpen(true)}>
            <History size={15} /> History
          </button>
          <button type="button" className={settingsOpen ? 'workspace-topnav-active' : ''} onClick={() => setSettingsOpen(true)}>
            <Settings2 size={15} /> Settings
          </button>
        </nav>

        <div className="workspace-top-actions">
          <ThemeToggleButton />
          <ExportPopover
            onExportPdf={() => void downloadPdf()}
            onExportTex={downloadTex}
            onExportDocx={downloadWord}
            onExportMd={downloadMd}
            onExportZip={downloadZip}
          />
          <button type="button" className="compile-button" onClick={compile} disabled={compileState === 'compiling'}>
            <Play size={14} fill="currentColor" /> {compileLabel}<ChevronDown size={14} />
          </button>
          {signedInUser ? (
            <button type="button" className="avatar-button" aria-label="Sign out" onClick={handleSignOut}>
              {(signedInUser.name || 'O').slice(0, 2).toUpperCase()}
            </button>
          ) : (
            <a className="avatar-button" aria-label="Sign in to sync" href="/api/auth/login">Sign in</a>
          )}
        </div>
      </header>

      <div className="workspace-body">
        {syncConflict && (
          <div className="sync-conflict-banner">
            <span>A synced project differs from this browser copy. Choose which version to keep.</span>
            <div className="sync-conflict-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => {
                  setFiles(syncConflict.files);
                  setActiveFile(syncConflict.activeFile);
                  setOpenTabs([syncConflict.activeFile]);
                  setProjectName(syncConflict.projectName);
                  setSyncConflict(null);
                  notify('Using the synced project');
                }}
              >
                Use synced copy
              </button>
              <button
                type="button"
                className="primary-button"
                onClick={() => {
                  setSyncConflict(null);
                  notify('Keeping this browser copy and syncing it');
                }}
              >
                Keep browser copy
              </button>
            </div>
          </div>
        )}

        <aside className={`workspace-sidebar ${leftOpen ? 'workspace-sidebar-open' : ''}`}>
          <div className="workspace-sidebar-head">
            <button type="button" className="sidebar-projects-trigger" onClick={() => setProjectsModalOpen(true)}>
              <FolderKanban size={15} />
              <span>{projectName}</span>
            </button>
            <div className="sidebar-head-actions">
              <button type="button" className="mini-icon-button" onClick={() => uploadInputRef.current?.click()} aria-label="Upload files" title="Upload files">
                <FileUp size={15} />
              </button>
              <button type="button" className="mini-icon-button" onClick={() => setNewFileOpen(true)} aria-label="Add file" title="New file">
                <Plus size={15} />
              </button>
              <button type="button" className="mini-icon-button mobile-only" onClick={() => setLeftOpen(false)} aria-label="Close project files">
                <X size={15} />
              </button>
              <input
                ref={uploadInputRef}
                type="file"
                multiple
                accept=".zip,.tex,.bib,.tikz,.md,.txt"
                onChange={handleUploadFiles}
                hidden
              />
            </div>
          </div>

          <div className="workspace-search">
            <Search size={14} />
            <input
              ref={searchInputRef}
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Find in project"
              aria-label="Find in project"
            />
            <span>⌘ P</span>
          </div>

          <div className="file-tree-label">
            <span>Project files</span>
            <button type="button" onClick={() => setNewFileOpen(true)}><Plus size={14} /> New</button>
          </div>

          <div className="workspace-file-tree">
            {fileRows.map((row) => {
              const isFolder = row.kind === 'folder';
              const isExpanded = expanded[row.path] ?? true;
              const parentPath = row.path.includes('/') ? row.path.split('/').slice(0, -1).join('/') : '';
              if (row.depth > 0 && expanded[parentPath] === false) return null;
              const isActive = row.path === activeFile;

              return (
                <div key={row.path} className={`workspace-file-row-wrap ${isActive ? 'workspace-file-active' : ''}`}>
                  <button
                    type="button"
                    className="workspace-file-row"
                    style={{ paddingLeft: `${12 + row.depth * 16}px` }}
                    onClick={() => {
                      if (isFolder) {
                        setExpanded((previous) => ({ ...previous, [row.path]: !isExpanded }));
                      } else {
                        selectFile(row.path);
                      }
                    }}
                  >
                    {isFolder ? (isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />) : <span className="tree-indent" />}
                    {isFolder && (isExpanded ? <FolderOpen className="workspace-file-icon workspace-folder-icon" /> : <Folder className="workspace-file-icon workspace-folder-icon" />)}
                    {!isFolder && fileIcon(row)}
                    <span className="workspace-file-name">{row.label}</span>
                  </button>
                  {!isFolder && (
                    <div className="file-row-actions">
                      <button
                        type="button"
                        className="file-row-action-btn"
                        aria-label={`Rename ${row.path}`}
                        title="Rename"
                        onClick={() => {
                          setRenameTarget(row.path);
                          setRenameValue(row.path);
                        }}
                      >
                        <Pencil size={12} />
                      </button>
                      {row.path !== 'main.tex' && (
                        <button
                          type="button"
                          className="file-row-action-btn is-danger"
                          aria-label={`Delete ${row.path}`}
                          title="Delete"
                          onClick={() => requestDeleteFile(row.path)}
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="workspace-sidebar-bottom">
            <div className="sidebar-suite-links">
              <Link className="sidebar-suite-link" href="/app/tools">Tools</Link>
              <Link className="sidebar-suite-link" href="/app/slides">Slides</Link>
              <Link className="sidebar-suite-link" href="/app/settings">Settings</Link>
            </div>
            <button type="button" className="sidebar-link" onClick={downloadZip}>
              <Download size={15} /> Download .zip <span>Archive</span>
            </button>
            <button type="button" className="sidebar-link" onClick={() => notify('Shortcuts: ⌘ P search · ⌘ Enter compile · ⌘ S save .tex')}>
              <Info size={15} /> Shortcuts <span>?</span>
            </button>
          </div>
        </aside>

        {leftOpen && <button type="button" className="workspace-mobile-scrim" onClick={() => setLeftOpen(false)} aria-label="Close project files" />}

        <main className="workspace-main">
          <div className="workspace-tabbar">
            {openTabs.map((tabPath) => {
              const isTabActive = tabPath === activeFile;
              return (
                <div key={tabPath} className={`workspace-tab-item ${isTabActive ? 'is-active' : ''}`}>
                  <button
                    type="button"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', border: 0, background: 'transparent', color: 'inherit', padding: '8px 0' }}
                    onClick={() => setActiveFile(tabPath)}
                  >
                    <FileCode2 size={14} />
                    <span>{tabPath}</span>
                  </button>
                  {openTabs.length > 1 && (
                    <button
                      type="button"
                      className="workspace-tab-close"
                      aria-label={`Close ${tabPath}`}
                      onClick={() => closeTab(tabPath)}
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              );
            })}
            <button type="button" className="workspace-tab-add" onClick={() => setNewFileOpen(true)} aria-label="Create a new file">
              <Plus size={15} />
            </button>
            <div className="workspace-tab-spacer" />
            <div className="workspace-toolbar-actions">
              <InsertPopover files={files} onInsert={insertAtCursor} />
              <div className="view-switcher desktop-view-switcher" role="group" aria-label="Editor view">
                <button type="button" className={viewMode === 'split' ? 'view-active' : ''} onClick={() => setViewMode('split')}>
                  <PanelLeft size={14} /> Split
                </button>
                <button type="button" className={viewMode === 'code' ? 'view-active' : ''} onClick={() => setViewMode('code')}>
                  <Code2 size={14} /> Code
                </button>
                <button type="button" className={viewMode === 'pdf' ? 'view-active' : ''} onClick={() => setViewMode('pdf')}>
                  <FileText size={14} /> PDF
                </button>
              </div>
              <button type="button" className="toolbar-icon desktop-only-action" onClick={() => void copySource()} title="Copy source" aria-label="Copy source">
                <Copy size={15} />
              </button>
              <button type="button" className="toolbar-icon desktop-only-action" onClick={downloadTex} title="Download TeX" aria-label="Download TeX">
                <ArrowDownToLine size={15} />
              </button>
            </div>
            <button type="button" className="panel-toggle" onClick={() => setRightOpen((previous) => !previous)} title="Toggle project inspector" aria-label="Toggle project inspector">
              <PanelRight size={15} />
            </button>
          </div>

          <div className="workspace-canvas" ref={workspaceRef} style={{ gridTemplateColumns: viewMode === 'split' ? `${editorPercent}% 6px 1fr` : viewMode === 'code' ? '1fr 0 0' : '0 0 1fr' }}>
            {viewMode !== 'pdf' && (
              <section className="editor-panel" aria-label="LaTeX source editor">
                <div className="editor-wrap">
                  <div className="editor-gutter" ref={gutterRef} style={{ fontSize: `${editorFontSize}px` }}>
                    {lines.map((_, index) => (
                      <div key={index} className={index + 1 === cursorPos.line ? 'line-number-active' : ''}>
                        {index + 1}
                      </div>
                    ))}
                  </div>
                  <div className="editor-code-layer">
                    <pre className="editor-highlight" ref={highlightRef} aria-hidden="true" style={{ fontSize: `${editorFontSize}px` }}>
                      {highlightedLines}
                    </pre>
                    <textarea
                      ref={textareaRef}
                      style={{ fontSize: `${editorFontSize}px` }}
                      value={currentSource}
                      onChange={(event) => {
                        updateSource(event.target.value);
                        updateCursorPosition();
                      }}
                      onPaste={(event) => {
                        if (!pasteMarkdownAsLatex || isViewingMarkdown) return;
                        const pasted = event.clipboardData.getData('text/plain');
                        if (!looksLikeMarkdown(pasted)) return;
                        event.preventDefault();
                        const converted = markdownToLatex(pasted, { stripHeadingNumbers: true });
                        const textarea = event.currentTarget;
                        const start = textarea.selectionStart;
                        const end = textarea.selectionEnd;
                        updateSource(`${currentSource.slice(0, start)}${converted}${currentSource.slice(end)}`);
                        requestAnimationFrame(() => {
                          textarea.selectionStart = start + converted.length;
                          textarea.selectionEnd = start + converted.length;
                          updateCursorPosition();
                        });
                        notify('Converted pasted Markdown to LaTeX');
                      }}
                      onClick={updateCursorPosition}
                      onKeyUp={updateCursorPosition}
                      onScroll={syncEditorScroll}
                      onKeyDown={(event) => {
                        if (event.key === 'Tab') {
                          event.preventDefault();
                          const textarea = event.currentTarget;
                          const start = textarea.selectionStart;
                          const end = textarea.selectionEnd;
                          updateSource(`${currentSource.slice(0, start)}  ${currentSource.slice(end)}`);
                          requestAnimationFrame(() => {
                            textarea.selectionStart = start + 2;
                            textarea.selectionEnd = start + 2;
                            updateCursorPosition();
                          });
                        }
                      }}
                      spellCheck={false}
                      wrap="off"
                      aria-label="LaTeX source"
                    />
                  </div>
                </div>
                <div className="editor-statusline">
                  <span><Circle size={8} fill="currentColor" /> UTF-8</span>
                  <span>Ln {cursorPos.line}, Col {cursorPos.col}</span>
                  <span className="editor-status-spacer" />
                  <span className={sourceIsValid ? 'valid-text' : 'error-text'}>
                    {sourceIsValid ? 'No syntax issues' : 'Unbalanced braces'}
                  </span>
                </div>
              </section>
            )}

            {viewMode === 'split' && (
              <button type="button" className="workspace-resizer" onPointerDown={() => { resizingRef.current = true; }} aria-label="Resize editor and PDF preview">
                <span />
              </button>
            )}

            {viewMode !== 'code' && (
              <section className="preview-panel" aria-label="Live document preview">
                <div className="preview-toolbar">
                  <div className="preview-title">
                    <div className="pdf-icon"><FileText size={15} /></div>
                    <div>
                      <strong>{isViewingMarkdown ? `Markdown preview` : 'Live PDF preview'}</strong>
                      <span>
                        {compileState === 'compiling'
                          ? `Compiling ${compiledFile}…`
                          : compileState === 'success'
                            ? `Compiled ${compiledFile} at ${lastCompiled}`
                            : `Target: ${compiledFile}`}
                      </span>
                    </div>
                  </div>
                  <div className="preview-actions">
                    <button
                      type="button"
                      className="toolbar-icon small"
                      onClick={() => setCompileTarget((prev) => (prev === 'main' ? 'current' : 'main'))}
                      title={compileTarget === 'main' ? 'Switch to compile currently open file' : 'Switch to compile main.tex'}
                    >
                      <span className="zoom-label">{compileTarget === 'main' ? 'main.tex' : 'Current file'}</span>
                    </button>
                    <button
                      type="button"
                      className="toolbar-icon small"
                      onClick={compile}
                      title={`Recompile ${compiledFile}`}
                      aria-label={`Recompile ${compiledFile}`}
                    >
                      <RotateCcw size={14} />
                    </button>
                    <button type="button" className="toolbar-icon small" onClick={cycleZoom} title="Cycle preview zoom">
                      <span className="zoom-label">{zoomPercent}%</span>
                    </button>
                    <button type="button" className="toolbar-icon small" onClick={downloadPdf} title="Download rendered PDF" aria-label="Download rendered PDF">
                      <Download size={14} />
                    </button>
                  </div>
                </div>
                <div className="pdf-stage">
                  <article className="pdf-sheet" style={{ transform: `scale(${zoomPercent / 100})` }}>
                    <div className="latex-compiled-doc" dangerouslySetInnerHTML={{ __html: previewHtml }} />
                  </article>
                </div>
              </section>
            )}
          </div>
        </main>

        {(rightOpen || mobileInspectorOpen) && (
          <aside className={`workspace-inspector ${mobileInspectorOpen ? 'workspace-inspector-open' : ''}`}>
            <div className="inspector-head">
              <h2>Project details</h2>
              <button
                type="button"
                className="mini-icon-button"
                onClick={() => {
                  setRightOpen(false);
                  setMobileInspectorOpen(false);
                }}
                aria-label="Close inspector"
              >
                <X size={15} />
              </button>
            </div>
            <div className="inspector-section">
              <span className="inspector-label">Render status</span>
              <div className={`build-card build-${compileState}`}>
                <div className="build-card-icon">
                  {compileState === 'compiling' ? <span className="compile-spinner" /> : compileState === 'error' ? <AlertTriangle size={16} /> : <Check size={16} />}
                </div>
                <div>
                  <strong>
                    {compileState === 'compiling'
                      ? 'Rendering project'
                      : compileState === 'error'
                        ? 'Render failed'
                        : compileState === 'success'
                          ? 'Preview rendered'
                          : 'Ready to render'}
                  </strong>
                  <span>
                    {compileState === 'error'
                      ? 'Unbalanced braces in main.tex'
                      : compileState === 'success'
                        ? `Rendered at ${lastCompiled}`
                        : 'Run compile to check source'}
                  </span>
                </div>
                <button type="button" onClick={compile} aria-label="Run render">
                  <Play size={13} fill="currentColor" />
                </button>
              </div>
            </div>
            <div className="inspector-section">
              <span className="inspector-label">Document</span>
              <div className="detail-row"><span>Renderer</span><strong>KaTeX preview</strong></div>
              <div className="detail-row"><span>Theorem style</span><strong>{latexStyle}</strong></div>
              <div className="detail-row"><span>Files</span><strong>{Object.keys(files).length} files</strong></div>
            </div>
            <div className="inspector-section">
              <span className="inspector-label">Exports</span>
              <button type="button" className="inspector-action" onClick={downloadTex}>
                <Download size={15} />
                <span><strong>Download .tex</strong><small>Save source</small></span>
                <ChevronRight size={14} />
              </button>
              <button type="button" className="inspector-action" onClick={downloadMd}>
                <FileText size={15} />
                <span><strong>Export .md</strong><small>Markdown file</small></span>
                <ChevronRight size={14} />
              </button>
              <button type="button" className="inspector-action" onClick={downloadZip}>
                <Archive size={15} />
                <span><strong>Download .zip</strong><small>Full project</small></span>
                <ChevronRight size={14} />
              </button>
              <button type="button" className="inspector-action" onClick={downloadPdf}>
                <FileText size={15} />
                <span><strong>Export PDF</strong><small>Print snapshot</small></span>
                <ChevronRight size={14} />
              </button>
            </div>
            <div className="inspector-section compile-log">
              <span className="inspector-label">Render log</span>
              {renderLogs.slice(0, 5).map((entry, idx) => (
                <div key={idx} className="log-line">
                  <span className="log-time">{entry.time}</span>
                  <span className={entry.level === 'ok' ? 'log-ok' : entry.level === 'err' ? 'log-err' : 'log-info'}>
                    {entry.level === 'ok' ? '✓' : entry.level === 'err' ? '!' : 'i'}
                  </span>
                  <span>{entry.text}</span>
                </div>
              ))}
            </div>
            <div className="inspector-footer">
              <TerminalSquare size={15} />
              <span>KaTeX 0.16</span>
              <span>Local preview</span>
            </div>
          </aside>
        )}

        {mobileInspectorOpen && (
          <button
            type="button"
            className="workspace-mobile-scrim"
            onClick={() => setMobileInspectorOpen(false)}
            aria-label="Close project details"
          />
        )}
      </div>

      <nav className="mobile-bottom-nav" aria-label="Mobile workspace navigation">
        <button
          type="button"
          className={leftOpen ? 'is-active' : ''}
          onClick={() => {
            setMobileInspectorOpen(false);
            setLeftOpen((prev) => !prev);
          }}
        >
          <Folder size={16} />
          <span>Files</span>
        </button>
        <button
          type="button"
          className={viewMode === 'code' && !leftOpen && !mobileInspectorOpen ? 'is-active' : ''}
          onClick={() => {
            setLeftOpen(false);
            setMobileInspectorOpen(false);
            setViewMode('code');
          }}
        >
          <Code2 size={16} />
          <span>Code</span>
        </button>
        <button
          type="button"
          className={viewMode === 'pdf' && !leftOpen && !mobileInspectorOpen ? 'is-active' : ''}
          onClick={() => {
            setLeftOpen(false);
            setMobileInspectorOpen(false);
            setViewMode('pdf');
          }}
        >
          <FileText size={16} />
          <span>Preview</span>
        </button>
        <button
          type="button"
          className={historyOpen ? 'is-active' : ''}
          onClick={() => {
            setLeftOpen(false);
            setMobileInspectorOpen(false);
            setHistoryOpen(true);
          }}
        >
          <History size={16} />
          <span>History</span>
        </button>
        <button
          type="button"
          className={mobileInspectorOpen ? 'is-active' : ''}
          onClick={() => {
            setLeftOpen(false);
            setRightOpen(true);
            setMobileInspectorOpen((prev) => !prev);
          }}
        >
          <Settings2 size={16} />
          <span>Details</span>
        </button>
      </nav>

      <footer className="workspace-statusbar">
        <div>
          <span className="status-branch"><GitBranch size={13} /> main</span>
          <span>{signedInUser ? 'Account sync on' : 'Local browser'}</span>
        </div>
        <div>
          <span className={compileState === 'error' ? 'status-error' : compileState === 'idle' ? 'status-warning' : 'status-success'}>
            <Circle size={8} fill="currentColor" />
            {compileState === 'error'
              ? 'Render failed'
              : compileState === 'compiling'
                ? 'Rendering…'
                : hasUnsavedChanges
                  ? 'Unsaved edits'
                  : 'All changes rendered'}
          </span>
          <span>⌘ Enter to render</span>
        </div>
      </footer>

      {toast && <div className="workspace-toast" role="status"><Check size={14} /> {toast}</div>}

      {newFileOpen && (
        <div className="modal-scrim" onClick={() => setNewFileOpen(false)}>
          <form className="new-file-modal" onSubmit={addFile} onClick={(event) => event.stopPropagation()}>
            <div className="new-file-head">
              <h2>Create a new file</h2>
              <button type="button" className="mini-icon-button" onClick={() => setNewFileOpen(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <label htmlFor="new-file-name">File path</label>
            <div className="new-file-input">
              <FileCode2 size={16} />
              <input id="new-file-name" autoFocus value={newFileName} onChange={(event) => setNewFileName(event.target.value)} />
            </div>
            <p>Use a path like <code>sections/methods.tex</code> or <code>notes.md</code>.</p>
            <div className="new-file-actions">
              <button type="button" className="secondary-button" onClick={() => setNewFileOpen(false)}>Cancel</button>
              <button type="submit" className="primary-button"><Plus size={14} /> Create file</button>
            </div>
          </form>
        </div>
      )}

      {renameTarget && (
        <div className="modal-scrim" onClick={() => setRenameTarget(null)}>
          <form className="new-file-modal" onSubmit={handleRenameSubmit} onClick={(event) => event.stopPropagation()}>
            <div className="new-file-head">
              <h2>Rename file</h2>
              <button type="button" className="mini-icon-button" onClick={() => setRenameTarget(null)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <label htmlFor="rename-file-name">New path</label>
            <div className="new-file-input">
              <FileCode2 size={16} />
              <input id="rename-file-name" autoFocus value={renameValue} onChange={(event) => setRenameValue(event.target.value)} />
            </div>
            <p>Renaming updates open tabs and preserves file contents.</p>
            <div className="new-file-actions">
              <button type="button" className="secondary-button" onClick={() => setRenameTarget(null)}>Cancel</button>
              <button type="submit" className="primary-button">Rename</button>
            </div>
          </form>
        </div>
      )}

      {historyOpen && (
        <div className="modal-scrim" onClick={() => setHistoryOpen(false)}>
          <div className="new-file-modal" onClick={(event) => event.stopPropagation()}>
            <div className="new-file-head">
              <h2>Version history</h2>
              <button type="button" className="mini-icon-button" onClick={() => setHistoryOpen(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <div className="history-list">
              {historyEntries.length === 0 ? (
                <p>No checkpoints yet. Compile or save a checkpoint to record a snapshot.</p>
              ) : (
                historyEntries.map((entry) => (
                  <div key={entry.id} className="history-row">
                    <div>
                      <strong>{entry.label}</strong>
                      <span>{entry.savedAt} · {Object.keys(entry.files).length} files</span>
                    </div>
                    <div className="project-row-actions">
                      <button
                        type="button"
                        className="secondary-button"
                        aria-label={`Download ${entry.savedAt} snapshot`}
                        onClick={() => {
                          const tex = entry.files['main.tex'] ?? '';
                          downloadFile(tex, `${entry.projectName}-${entry.savedAt.replace(/:/g, '-')}.tex`, 'application/x-tex;charset=utf-8');
                          notify(`Downloaded snapshot from ${entry.savedAt}`);
                        }}
                      >
                        <Download size={13} />
                      </button>
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => {
                          setFiles(entry.files);
                          setProjectName(entry.projectName);
                          if (entry.activeFile in entry.files) setActiveFile(entry.activeFile);
                          setHistoryOpen(false);
                          notify(`Restored snapshot from ${entry.savedAt}`);
                        }}
                      >
                        <RotateCcw size={13} /> Restore
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="new-file-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => {
                  recordCheckpoint('Manual checkpoint', files);
                  notify('Saved checkpoint');
                }}
              >
                <Plus size={14} /> Save checkpoint
              </button>
              <button type="button" className="primary-button" onClick={() => setHistoryOpen(false)}>Done</button>
            </div>
          </div>
        </div>
      )}

      {settingsOpen && (
        <div className="modal-scrim" onClick={() => setSettingsOpen(false)}>
          <div className="new-file-modal" onClick={(event) => event.stopPropagation()}>
            <div className="new-file-head">
              <h2>Project settings</h2>
              <button type="button" className="mini-icon-button" onClick={() => setSettingsOpen(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <div className="settings-grid">
              <label className="settings-field">
                <span>Theorem style</span>
                <select
                  className="settings-select"
                  value={latexStyle}
                  onChange={(e) => setLatexStyle(e.target.value as LatexThemeStyle)}
                >
                  <option value="classic">Classic</option>
                  <option value="tagged">Tagged</option>
                  <option value="boxed">Boxed</option>
                </select>
              </label>
              <label className="settings-field">
                <span>Editor font size</span>
                <select
                  className="settings-select"
                  value={editorFontSize}
                  onChange={(e) => setEditorFontSize(Number(e.target.value) as 12 | 13 | 14)}
                >
                  <option value={12}>12 px</option>
                  <option value={13}>13 px</option>
                  <option value={14}>14 px</option>
                </select>
              </label>
              <label className="settings-field">
                <span>Auto-compile on edit</span>
                <input
                  type="checkbox"
                  checked={autoCompile}
                  onChange={(e) => setAutoCompile(e.target.checked)}
                />
              </label>
              <label className="settings-field">
                <span>Convert pasted Markdown to LaTeX</span>
                <input
                  type="checkbox"
                  checked={pasteMarkdownAsLatex}
                  onChange={(e) => setPasteMarkdownAsLatex(e.target.checked)}
                />
              </label>
            </div>
            <div className="new-file-actions">
              <Link className="secondary-button" href="/app/settings">All preferences</Link>
              <button type="button" className="primary-button" onClick={() => setSettingsOpen(false)}>Done</button>
            </div>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="modal-scrim" onClick={() => setConfirmDelete(null)}>
          <div className="new-file-modal" role="alertdialog" aria-label="Confirm deletion" onClick={(e) => e.stopPropagation()}>
            <div className="new-file-head">
              <h2>{confirmDelete.kind === 'project' ? 'Delete project' : 'Delete file'}</h2>
              <button type="button" className="mini-icon-button" onClick={() => setConfirmDelete(null)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <p>
              Are you sure you want to delete <code>{confirmDelete.label}</code>? This cannot be undone.
            </p>
            <div className="new-file-actions">
              <button type="button" className="secondary-button" onClick={() => setConfirmDelete(null)}>Cancel</button>
              <button type="button" className="danger-button" onClick={executeConfirmDelete}>
                <Trash2 size={14} /> Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <ProjectsPanelModal
        open={projectsModalOpen}
        projects={projects}
        activeProjectId={activeProjectId}
        onClose={() => setProjectsModalOpen(false)}
        onSelectProject={openProjectInEditor}
        onCreateProject={createProject}
        onUploadProject={(file) => void handleUploadProjectFile(file)}
        onDuplicateProject={duplicateProject}
        onDeleteProject={requestDeleteProject}
      />
    </div>
  );
}
