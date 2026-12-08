'use client';

import { X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

/**
 * Registers the offline worker and, when a new version of the site has downloaded, offers a
 * reload. It never reloads by itself, and stays quiet during a practice or test.
 */
export function ServiceWorkerRegistration() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [reloading, setReloading] = useState(false);
  // Set only by the Reload button. A first visit also changes the controller (the worker claims
  // the page), and reloading then would throw away whatever the visitor had started.
  const reloadRequested = useRef(false);
  const reloaded = useRef(false);
  const pathname = usePathname() ?? '/';

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    let registration: ServiceWorkerRegistration | undefined;

    // Only a worker that starts installing while an older one already runs the page is a new
    // version. Safari claims the page before telling it "installed" on a first visit, so checking
    // the controller at that point mistook the first install for an update.
    const watch = (worker: ServiceWorker | null) => {
      if (!worker || !navigator.serviceWorker.controller) return;
      const check = () => {
        if (worker.state === 'installed') setWaiting(worker);
        else if (worker.state === 'activated' || worker.state === 'redundant') {
          setWaiting((current) => (current === worker ? null : current));
        }
      };
      check();
      worker.addEventListener('statechange', check);
    };
    const onControllerChange = () => {
      if (!reloadRequested.current || reloaded.current) return;
      reloaded.current = true;
      window.location.reload();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void registration?.update().catch(() => {});
    };

    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        registration = reg;
        if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting);
        reg.addEventListener('updatefound', () => watch(reg.installing));
      })
      .catch(() => {
        // Online practice still works when the browser refuses offline storage.
      });
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  if (!waiting || dismissed || pathname.startsWith('/exam')) return null;

  return (
    <div className="toast-viewport update-prompt">
      <div className="toast" role="status">
        <span className="toast__message">A new version of this site is ready.</span>
        <button
          className="toast__action"
          disabled={reloading}
          onClick={() => {
            setReloading(true);
            reloadRequested.current = true;
            waiting.postMessage({ type: 'SKIP_WAITING' });
          }}
          type="button"
        >
          {reloading ? 'Reloading…' : 'Reload'}
        </button>
        <button
          aria-label="Later"
          className="toast__close"
          onClick={() => setDismissed(true)}
          type="button"
        >
          <X aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
