'use client';

import { useEffect, useState } from 'react';
import { THEME_KEY } from '@/lib/storage';

export type ThemeChoice = 'system' | 'light' | 'dark';
const CHANGE_EVENT = 'ns-learner-theme-change';

function readChoice(): ThemeChoice {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    return stored === 'light' || stored === 'dark' ? stored : 'system';
  } catch {
    return 'system';
  }
}

/** Applies a choice to the page. The head script (ThemeScript) does the same before first paint. */
export function applyTheme(choice: ThemeChoice): void {
  const theme =
    choice === 'system'
      ? window.matchMedia?.('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : choice;
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
}

export function useTheme(): { choice: ThemeChoice; setChoice: (next: ThemeChoice) => void } {
  const [choice, setChoiceState] = useState<ThemeChoice>('system');

  useEffect(() => {
    const sync = () => {
      const next = readChoice();
      setChoiceState(next);
      applyTheme(next);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_KEY || event.key === null) sync();
    };
    sync();
    window.addEventListener('storage', onStorage);
    window.addEventListener(CHANGE_EVENT, sync);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(CHANGE_EVENT, sync);
    };
  }, []);

  function setChoice(next: ThemeChoice): void {
    try {
      if (next === 'system') window.localStorage.removeItem(THEME_KEY);
      else window.localStorage.setItem(THEME_KEY, next);
    } catch {
      // Keeping the choice is best-effort; it still applies to this visit.
    }
    setChoiceState(next);
    applyTheme(next);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }

  return { choice, setChoice };
}
