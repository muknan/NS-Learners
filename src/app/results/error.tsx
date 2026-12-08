'use client';

import { Button, ButtonLink } from '@/components/ui/Button';

export default function ResultsError({ reset }: { reset: () => void }) {
  return (
    <main className="page-shell">
      <section className="error-state" role="alert">
        <h1>These results didn&apos;t load</h1>
        <p>
          Your scores and progress are still saved. Try again, or see them on the Progress page.
        </p>
        <div className="empty-page__actions">
          <Button onClick={reset}>Try again</Button>
          <ButtonLink href="/progress" tone="secondary">
            Your progress
          </ButtonLink>
        </div>
      </section>
    </main>
  );
}
