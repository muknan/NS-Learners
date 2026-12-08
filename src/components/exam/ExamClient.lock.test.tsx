import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import questions from '@/data/questions.json';
import type { Question } from '@/types/exam';
import { ExamClient } from './ExamClient';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/exam/',
  useSearchParams: () => ({ get: () => 'rules-drill' }),
}));

type Callback = (lock: object | null) => Promise<unknown> | unknown;
interface Options {
  ifAvailable?: boolean;
  signal?: AbortSignal;
}

/**
 * Behaves like the browser's Web Locks: a granted request's callback runs a task later, and the
 * lock stays held until the callback's promise settles. Waiting requests queue; ifAvailable
 * answers null at once when the lock is held; an abort rejects a waiting request.
 */
function fakeLocks() {
  const held = new Set<string>();
  const queues = new Map<string, Array<() => void>>();
  const grant = (name: string, callback: Callback) =>
    new Promise((resolve, reject) => {
      held.add(name);
      setTimeout(() => {
        Promise.resolve()
          .then(() => callback({ name }))
          .then(resolve, reject)
          .finally(() => {
            held.delete(name);
            queues.get(name)?.shift()?.();
          });
      }, 0);
    });
  return {
    holdForever(name: string) {
      held.add(name);
    },
    request(name: string, options: Options | Callback, maybe?: Callback): Promise<unknown> {
      const callback = (typeof options === 'function' ? options : maybe)!;
      const opts = typeof options === 'function' ? {} : options;
      if (!held.has(name)) return grant(name, callback);
      if (opts.ifAvailable) return Promise.resolve(callback(null));
      return new Promise((resolve, reject) => {
        const go = () => grant(name, callback).then(resolve, reject);
        const queue = queues.get(name) ?? [];
        queue.push(go);
        queues.set(name, queue);
        opts.signal?.addEventListener('abort', () => {
          queues.set(
            name,
            (queues.get(name) ?? []).filter((entry) => entry !== go),
          );
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    },
  };
}

describe('ExamClient tab lock', () => {
  let locks: ReturnType<typeof fakeLocks>;
  beforeEach(() => {
    localStorage.clear();
    // jsdom has no element scrolling; the question card scrolls its area to the top.
    Element.prototype.scrollTo ??= () => {};
    locks = fakeLocks();
    Object.defineProperty(navigator, 'locks', { configurable: true, value: locks });
  });
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'locks');
  });

  it('a quick remount in the same tab is not mistaken for another tab', async () => {
    const first = render(<ExamClient questions={questions as Question[]} />);
    first.unmount();
    render(<ExamClient questions={questions as Question[]} />);
    expect(await screen.findByTestId('exam-shell', {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.queryByText('This is already open in another tab')).toBeNull();
  });

  it('a mode held by another tab still says so', async () => {
    locks.holdForever('ns-exam-mode-rules-drill');
    render(<ExamClient questions={questions as Question[]} />);
    expect(
      await screen.findByText('This is already open in another tab', {}, { timeout: 4000 }),
    ).toBeTruthy();
    await act(async () => {});
  });
});
