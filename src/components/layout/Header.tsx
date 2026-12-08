'use client';

import { BarChart3, BookOpen, Home, Layers, Settings } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { SettingsPanel } from '@/components/layout/SettingsPanel';

const LINKS = [
  { href: '/', label: 'Home', short: 'Home', icon: Home },
  { href: '/progress', label: 'Progress', short: 'Progress', icon: BarChart3 },
  { href: '/flashcards', label: 'Flashcards', short: 'Cards', icon: Layers },
  { href: '/handbooks', label: 'Handbook', short: 'Handbook', icon: BookOpen },
] as const;

function useCurrentPath(): string {
  const raw = usePathname() ?? '/';
  return raw.replace(/\/$/, '') || '/';
}

export function Header() {
  const pathname = useCurrentPath();
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <>
      <header className="site-header">
        <Link href="/" prefetch={false} className="site-logo" aria-label="NS Learner Test, home">
          <span className="site-logo__mark" aria-hidden="true">
            NS
          </span>
          <span className="site-logo__title">Learner Test</span>
        </Link>

        <nav className="site-nav" aria-label="Main">
          {LINKS.map((link) => (
            <Link
              aria-current={pathname === link.href ? 'page' : undefined}
              href={link.href}
              key={link.href}
              prefetch={false}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <button
          aria-expanded={settingsOpen}
          aria-haspopup="dialog"
          aria-label="Settings"
          className="icon-button site-header__settings"
          onClick={() => setSettingsOpen(true)}
          type="button"
        >
          <Settings aria-hidden="true" />
        </button>
      </header>

      <nav className="tab-bar" aria-label="Main">
        {LINKS.map(({ href, short, icon: Icon }) => (
          <Link
            aria-current={pathname === href ? 'page' : undefined}
            href={href}
            key={href}
            prefetch={false}
          >
            <Icon aria-hidden="true" />
            <span>{short}</span>
          </Link>
        ))}
      </nav>

      <SettingsPanel open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}
