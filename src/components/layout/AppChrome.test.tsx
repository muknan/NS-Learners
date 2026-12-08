import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { AppChrome } from '@/components/layout/AppChrome';

let pathname = '/';
const push = vi.fn();

vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push }),
}));

describe('AppChrome', () => {
  beforeEach(() => {
    pathname = '/';
    push.mockClear();
    window.localStorage.clear();
  });

  it('does not render the site header on exam routes', () => {
    pathname = '/exam';

    render(
      <AppChrome>
        <main>Exam route</main>
      </AppChrome>,
    );

    expect(screen.queryByLabelText(/NS Learner Test, home/i)).not.toBeInTheDocument();
    expect(screen.getByText('Exam route')).toBeInTheDocument();
  });

  it.each(['/', '/handbooks', '/results', '/progress'])(
    'renders the site header on %s',
    (route) => {
      pathname = route;

      render(
        <AppChrome>
          <main>Page route</main>
        </AppChrome>,
      );

      expect(screen.getByLabelText(/NS Learner Test, home/i)).toBeInTheDocument();
    },
  );

  it.each([
    ['/handbooks/', 'Handbook'],
    ['/flashcards/', 'Flashcards'],
    ['/progress/', 'Progress'],
  ])('marks the %s nav links current with trailing slashes', (route, label) => {
    pathname = route;

    render(
      <AppChrome>
        <main>Page route</main>
      </AppChrome>,
    );

    const names = label === 'Flashcards' ? ['Flashcards', 'Cards'] : [label];
    const links = names.flatMap((name) => screen.getAllByRole('link', { name }));
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(link).toHaveAttribute('aria-current', 'page');
  });

  it('says so when the browser goes offline and clears it when back online', () => {
    render(
      <AppChrome>
        <main>Page route</main>
      </AppChrome>,
    );
    const online = vi.spyOn(window.navigator, 'onLine', 'get');

    online.mockReturnValue(false);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(screen.getByText(/You're offline/)).toBeInTheDocument();

    online.mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(screen.queryByText(/You're offline/)).not.toBeInTheDocument();
    online.mockRestore();
  });
});
