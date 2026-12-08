'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Footer } from '@/components/layout/Footer';
import { Header } from '@/components/layout/Header';

export function AppChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [online, setOnline] = useState(true);
  const examActive = pathname?.startsWith('/exam') ?? false;

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  const offline = online ? null : (
    <div role="status" className="offline-banner">
      You&apos;re offline. Practice still works; handbook PDFs you haven&apos;t opened before
      won&apos;t.
    </div>
  );

  if (examActive) {
    return (
      <div className="exam-root">
        {offline}
        {children}
      </div>
    );
  }

  return (
    <div className="app-root">
      {offline}
      <Header />
      {children}
      <Footer />
    </div>
  );
}
