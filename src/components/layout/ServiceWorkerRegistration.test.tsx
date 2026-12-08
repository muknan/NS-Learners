import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ServiceWorkerRegistration } from './ServiceWorkerRegistration';

vi.mock('next/navigation', () => ({ usePathname: () => '/' }));

/** A worker and registration that fire events in the order a browser does. */
class FakeWorker extends EventTarget {
  state = 'installing';
  postMessage = vi.fn();
  to(state: string) {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
}

function fakeContainer(initial: { controller: object | null; waiting?: FakeWorker }) {
  const container = new EventTarget() as EventTarget & {
    controller: object | null;
    register: () => Promise<unknown>;
  };
  const registration = new EventTarget() as EventTarget & {
    installing: FakeWorker | null;
    waiting: FakeWorker | null;
    update: () => Promise<void>;
  };
  registration.installing = null;
  registration.waiting = initial.waiting ?? null;
  registration.update = async () => {};
  container.controller = initial.controller;
  container.register = async () => registration;
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: container });
  return {
    container,
    /** A worker starts installing (updatefound), as on a first visit or after a deploy. */
    async startInstall() {
      const worker = new FakeWorker();
      registration.installing = worker;
      registration.dispatchEvent(new Event('updatefound'));
      return worker;
    },
  };
}

describe('the new-version prompt', () => {
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'production');
  });
  afterEach(() => {
    cleanup(); // unmount while the fake container still exists
    vi.unstubAllEnvs();
    Reflect.deleteProperty(navigator, 'serviceWorker');
  });

  it('stays away on a first visit, even when Safari claims the page before "installed" arrives', async () => {
    const sw = fakeContainer({ controller: null });
    render(<ServiceWorkerRegistration />);
    await act(async () => {});
    const worker = await sw.startInstall();
    // Safari's order: the page is claimed, then the page hears "installed".
    await act(async () => {
      sw.container.controller = {};
      worker.to('installed');
      worker.to('activating');
      worker.to('activated');
    });
    expect(screen.queryByText('A new version of this site is ready.')).toBeNull();
  });

  it('shows when a new version installs while an older one runs the page', async () => {
    const sw = fakeContainer({ controller: {} });
    render(<ServiceWorkerRegistration />);
    await act(async () => {});
    const worker = await sw.startInstall();
    await act(async () => worker.to('installed'));
    expect(screen.getByText('A new version of this site is ready.')).toBeTruthy();
  });

  it('shows on load when a new version is already waiting', async () => {
    fakeContainer({
      controller: {},
      waiting: Object.assign(new FakeWorker(), { state: 'installed' }),
    });
    render(<ServiceWorkerRegistration />);
    await act(async () => {});
    expect(screen.getByText('A new version of this site is ready.')).toBeTruthy();
  });
});
