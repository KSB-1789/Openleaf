'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

const SUITE_LINKS = [
  { href: '/app', label: 'Editor' },
  { href: '/app/tools', label: 'Tools' },
  { href: '/app/slides', label: 'Slides' },
  { href: '/app/conversions', label: 'Library' },
  { href: '/app/settings', label: 'Settings' },
  { href: '/app/help', label: 'Help' },
];

export default function SuiteTopNav() {
  const pathname = usePathname();
  if (pathname === '/app') return null;

  return (
    <header className="suite-topnav">
      <Link href="/app" className="suite-brand-link">
        <ArrowLeft size={14} />
        <span className="workspace-mark" aria-hidden="true"><span>∕</span><span>∕</span><span>∕</span></span>
        <span className="workspace-brand">Open<span>leaf</span></span>
      </Link>
      <nav className="suite-nav-links" aria-label="Openleaf suite">
        {SUITE_LINKS.map((item) => {
          const active = item.href === '/app' ? pathname === '/app' : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`suite-nav-pill ${active ? 'is-active' : ''}`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}

