'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Cloud, Download, GitBranch, Laptop, LogIn, LogOut, User, X } from 'lucide-react';

export type SignedInUser = {
  name: string;
  email: string | null;
};

export type SyncState = 'local' | 'syncing' | 'synced' | 'error';

type SaveLocationPopoverProps = {
  projectName: string;
  files: Record<string, string>;
  signedInUser: SignedInUser | null;
  syncState: SyncState;
  onDownloadZip: () => void;
  onSignOut: () => Promise<void>;
  onNotify: (message: string) => void;
};

type GitHubConnection = {
  repo: string;
  branch: string;
  token: string;
};

const GITHUB_STORAGE_KEY = 'openleaf-github-target:v1';

export default function SaveLocationPopover({
  projectName,
  files,
  signedInUser,
  syncState,
  onDownloadZip,
  onSignOut,
  onNotify,
}: SaveLocationPopoverProps) {
  const [open, setOpen] = useState(false);
  const [githubFormOpen, setGithubFormOpen] = useState(false);
  const [repo, setRepo] = useState('');
  const [branch, setBranch] = useState('main');
  const [token, setToken] = useState('');
  const [pushing, setPushing] = useState(false);
  const [connectedRepo, setConnectedRepo] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(GITHUB_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<GitHubConnection>;
        if (parsed.repo) {
          setRepo(parsed.repo);
          setConnectedRepo(parsed.repo);
        }
        if (parsed.branch) setBranch(parsed.branch);
        if (parsed.token) setToken(parsed.token);
      }
    } catch {
      /* sessionStorage may be unavailable */
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const pillLabel = signedInUser
    ? syncState === 'syncing'
      ? 'Syncing to account'
      : syncState === 'error'
        ? 'Sync paused'
        : 'Synced to account'
    : 'Only in this browser';

  const handleSaveGitHub = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedRepo = repo.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '');
    if (!trimmedRepo.includes('/')) {
      onNotify('Enter repository as owner/repo');
      return;
    }
    const cleanBranch = branch.trim() || 'main';
    setRepo(trimmedRepo);
    setBranch(cleanBranch);
    setConnectedRepo(trimmedRepo);
    setGithubFormOpen(false);
    try {
      window.sessionStorage.setItem(
        GITHUB_STORAGE_KEY,
        JSON.stringify({ repo: trimmedRepo, branch: cleanBranch, token: token.trim() })
      );
    } catch {
      /* ignore */
    }
    onNotify(`Connected ${trimmedRepo}`);
  };

  const handlePushGitHub = async () => {
    if (!connectedRepo || !token.trim()) {
      setGithubFormOpen(true);
      return;
    }
    setPushing(true);
    try {
      const headers = {
        Authorization: `Bearer ${token.trim()}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      };
      for (const [filePath, content] of Object.entries(files)) {
        const apiUrl = `https://api.github.com/repos/${connectedRepo}/contents/${encodeURIComponent(filePath).replace(/%2F/g, '/')}`;
        let existingSha: string | undefined;
        const headRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { headers });
        if (headRes.ok) {
          const existing = (await headRes.json()) as { sha?: string };
          existingSha = existing.sha;
        }
        const encodedContent = btoa(unescape(encodeURIComponent(content)));
        const putRes = await fetch(apiUrl, {
          method: 'PUT',
          headers,
          body: JSON.stringify({
            message: `Update ${filePath} from Openleaf (${projectName})`,
            content: encodedContent,
            branch,
            ...(existingSha ? { sha: existingSha } : {}),
          }),
        });
        if (!putRes.ok) {
          const errText = await putRes.text();
          throw new Error(errText || `GitHub returned ${putRes.status}`);
        }
      }
      onNotify(`Pushed ${Object.keys(files).length} files to ${connectedRepo}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'GitHub push failed';
      onNotify(message.slice(0, 80));
    } finally {
      setPushing(false);
    }
  };

  return (
    <div className="save-popover-anchor" ref={containerRef}>
      <button
        type="button"
        className={`save-status-pill ${signedInUser ? 'is-synced' : 'is-local'}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        {signedInUser ? <Cloud size={12} /> : <Laptop size={12} />}
        <span>{pillLabel}</span>
      </button>

      {open && (
        <div className="save-popover" role="dialog" aria-label="Where this project is saved">
          <div className="save-popover-head">
            <div>
              <h2>Where this project is saved</h2>
              <p>
                {signedInUser
                  ? 'Changes are saved in this browser and synced to your account.'
                  : 'Only this browser has a copy. Clearing its data would lose it.'}
              </p>
            </div>
            <button
              type="button"
              className="mini-icon-button"
              onClick={() => setOpen(false)}
              aria-label="Close save locations"
            >
              <X size={14} />
            </button>
          </div>

          <div className="save-popover-list">
            <div className="save-popover-row">
              <Laptop size={15} className="save-row-icon" />
              <div className="save-row-body">
                <div className="save-row-top">
                  <strong>This browser</strong>
                  <span className="save-row-badge is-ok">Saved</span>
                </div>
                <p>Clearing this site&apos;s data in the browser deletes it.</p>
              </div>
            </div>

            <div className="save-popover-row">
              <User size={15} className="save-row-icon" />
              <div className="save-row-body">
                <div className="save-row-top">
                  <strong>Your account</strong>
                  <span className={`save-row-badge ${signedInUser ? 'is-ok' : ''}`}>
                    {signedInUser ? (syncState === 'syncing' ? 'Syncing' : 'Synced') : 'Not saved'}
                  </span>
                </div>
                <p>
                  {signedInUser
                    ? `Signed in as ${signedInUser.email || signedInUser.name}.`
                    : 'Sign in to share it or open it anywhere.'}
                </p>
                {signedInUser ? (
                  <button
                    type="button"
                    className="save-row-button"
                    onClick={async () => {
                      await onSignOut();
                      setOpen(false);
                    }}
                  >
                    <LogOut size={13} />
                    <span>Sign out</span>
                  </button>
                ) : (
                  <a className="save-row-button" href="/api/auth/login">
                    <LogIn size={13} />
                    <span>Sign in to save to your account</span>
                  </a>
                )}
              </div>
            </div>

            <div className="save-popover-row">
              <GitBranch size={15} className="save-row-icon" />
              <div className="save-row-body">
                <div className="save-row-top">
                  <strong>GitHub</strong>
                  <span className={`save-row-badge ${connectedRepo ? 'is-ok' : ''}`}>
                    {connectedRepo ? connectedRepo : 'Not connected'}
                  </span>
                </div>
                <p>Push the project to a repository you own.</p>
                {!githubFormOpen ? (
                  <div className="save-row-actions">
                    <button
                      type="button"
                      className="save-row-button"
                      onClick={() => (connectedRepo ? void handlePushGitHub() : setGithubFormOpen(true))}
                      disabled={pushing}
                    >
                      <GitBranch size={13} />
                      <span>{pushing ? 'Pushing…' : connectedRepo ? 'Push changes' : 'Connect GitHub'}</span>
                    </button>
                    {connectedRepo && (
                      <button
                        type="button"
                        className="save-row-link"
                        onClick={() => setGithubFormOpen(true)}
                      >
                        Edit
                      </button>
                    )}
                  </div>
                ) : (
                  <form className="github-connect-form" onSubmit={handleSaveGitHub}>
                    <input
                      type="text"
                      placeholder="owner/repo"
                      value={repo}
                      onChange={(e) => setRepo(e.target.value)}
                      aria-label="GitHub repository"
                    />
                    <input
                      type="text"
                      placeholder="Branch (main)"
                      value={branch}
                      onChange={(e) => setBranch(e.target.value)}
                      aria-label="GitHub branch"
                    />
                    <input
                      type="password"
                      placeholder="Personal access token (repo scope)"
                      value={token}
                      onChange={(e) => setToken(e.target.value)}
                      aria-label="GitHub personal access token"
                    />
                    <div className="github-form-actions">
                      <button type="button" className="save-row-link" onClick={() => setGithubFormOpen(false)}>
                        Cancel
                      </button>
                      <button type="submit" className="save-row-button">
                        Save target
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>

            <button
              type="button"
              className="save-popover-row is-clickable"
              onClick={() => {
                onDownloadZip();
                setOpen(false);
              }}
            >
              <Download size={15} className="save-row-icon" />
              <div className="save-row-body">
                <div className="save-row-top">
                  <strong>Download .zip</strong>
                  <span className="save-row-badge">a copy you keep</span>
                </div>
              </div>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

