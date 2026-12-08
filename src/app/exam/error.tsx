'use client';

import { Button, ButtonLink } from '@/components/ui/Button';

export default function ExamError({ reset }: { reset: () => void }) {
  return (
    <main className="page-shell">
      <section className="error-state" role="alert">
        <h1>This practice didn&apos;t load</h1>
        <p>Your saved answers are still here. Try again, or go home and resume from there.</p>
        <div className="empty-page__actions">
          <Button onClick={reset}>Try again</Button>
          <ButtonLink href="/" tone="secondary">
            Go home
          </ButtonLink>
        </div>
      </section>
    </main>
  );
}
