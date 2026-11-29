'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Archive, ChevronDown, Download, FileCode2, FileText } from 'lucide-react';

type ExportPopoverProps = {
  onExportPdf: () => void;
  onExportTex: () => void;
  onExportDocx: () => void;
  onExportMd: () => void;
  onExportZip: () => void;
};

export default function ExportPopover({
  onExportPdf,
  onExportTex,
  onExportDocx,
  onExportMd,
  onExportZip,
}: ExportPopoverProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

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
    <div className="export-popover-anchor" ref={ref}>
      <button
        type="button"
        className="ghost-action"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        title="Export document"
      >
        <Download size={15} />
        <span>Export</span>
        <ChevronDown size={13} />
      </button>

      {open && (
        <div className="export-popover" role="menu" aria-label="Export options">
          <button
            type="button"
            role="menuitem"
            className="export-menu-item"
            onClick={() => {
              onExportPdf();
              setOpen(false);
            }}
          >
            <FileText size={15} />
            <div>
              <strong>PDF (.pdf)</strong>
              <span>Rendered document</span>
            </div>
          </button>
          <button
            type="button"
            role="menuitem"
            className="export-menu-item"
            onClick={() => {
              onExportTex();
              setOpen(false);
            }}
          >
            <FileCode2 size={15} />
            <div>
              <strong>LaTeX (.tex)</strong>
              <span>Main source file</span>
            </div>
          </button>
          <button
            type="button"
            role="menuitem"
            className="export-menu-item"
            onClick={() => {
              onExportDocx();
              setOpen(false);
            }}
          >
            <FileText size={15} />
            <div>
              <strong>Word (.docx)</strong>
              <span>Editable document</span>
            </div>
          </button>
          <button
            type="button"
            role="menuitem"
            className="export-menu-item"
            onClick={() => {
              onExportMd();
              setOpen(false);
            }}
          >
            <FileText size={15} />
            <div>
              <strong>Markdown (.md)</strong>
              <span>Plain text notes</span>
            </div>
          </button>
          <button
            type="button"
            role="menuitem"
            className="export-menu-item"
            onClick={() => {
              onExportZip();
              setOpen(false);
            }}
          >
            <Archive size={15} />
            <div>
              <strong>Project (.zip)</strong>
              <span>All project files</span>
            </div>
          </button>
        </div>
      )}
    </div>
  );
}

