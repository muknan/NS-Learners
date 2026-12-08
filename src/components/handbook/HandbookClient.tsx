'use client';

import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useFocusedPractice } from '@/components/practice/useFocusedPractice';
import { Button } from '@/components/ui/Button';
import { plural } from '@/lib/format';
import type { Chapter } from '@/lib/handbook';
import { PROGRESS_CHANGE_EVENT, readProgress, summarize, type ProgressStore } from '@/lib/progress';

/** Below this many questions a chapter round would repeat itself, so it gets no practise button. */
const MIN_PRACTICE = 5;

export function HandbookClient({
  chapters,
  testPage,
  links,
}: {
  chapters: Chapter[];
  testPage: string;
  links: { label: string; href: string; note: string }[];
}) {
  const [progress, setProgress] = useState<ProgressStore | null>(null);
  const focus = useFocusedPractice();

  useEffect(() => {
    const sync = () => setProgress(readProgress());
    sync();
    window.addEventListener('storage', sync);
    window.addEventListener(PROGRESS_CHANGE_EVENT, sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener(PROGRESS_CHANGE_EVENT, sync);
    };
  }, []);

  return (
    <div className="handbook">
      <header className="page-head">
        <h1>Handbook</h1>
        <p>
          The official Nova Scotia Driver&apos;s Handbook, chapter by chapter. Every practice
          question here comes from it. Chapters 2 and 3 matter most.
        </p>
      </header>

      <section className="test-facts" aria-labelledby="test-facts-title">
        <h2 id="test-facts-title">The real Class 7 knowledge test</h2>
        <ul>
          <li>Two parts: rules of the road, and road sign recognition.</li>
          <li>20 multiple-choice questions in each part. You need 16 right in each.</li>
          <li>30 minutes for each part.</li>
          <li>Online on a computer with a webcam, or in person. In English or French.</li>
          <li>If you fail one part, you only retake that part.</li>
        </ul>
        <a className="text-link" href={testPage} rel="noreferrer" target="_blank">
          Nova Scotia&apos;s page about the test
          <ExternalLink aria-hidden="true" />
        </a>
      </section>

      <ol className="chapter-list">
        {chapters.map((chapter) => {
          const ids = new Set(chapter.questionIds);
          const summary = progress && ids.size ? summarize(progress, (id) => ids.has(id)) : null;
          const titleId = `chapter-${chapter.number}`;
          return (
            <li className="chapter" key={chapter.number} aria-labelledby={titleId}>
              <div className="chapter__head">
                <span className="chapter__number" aria-hidden="true">
                  {chapter.number}
                </span>
                <div>
                  <h2 id={titleId}>
                    <span className="visually-hidden">Chapter {chapter.number}: </span>
                    {chapter.title}
                  </h2>
                  <p className="chapter__note">{chapter.note}</p>
                  {ids.size ? (
                    <p className="chapter__meta">
                      {plural(ids.size, 'practice question')}
                      {summary && summary.seen >= 3 && summary.accuracy !== null
                        ? ` · you've tried ${summary.seen}, ${summary.accuracy}% of answers right`
                        : summary?.seen
                          ? ` · you've tried ${summary.seen}`
                          : ''}
                    </p>
                  ) : null}
                </div>
              </div>

              {chapter.keyPoints.length || chapter.number === 3 ? (
                <details className="chapter__points">
                  <summary>Key points</summary>
                  <dl>
                    {chapter.keyPoints.map((point) => (
                      <div key={point.title}>
                        <dt>{point.title}</dt>
                        <dd>{point.text}</dd>
                      </div>
                    ))}
                  </dl>
                  {chapter.number === 3 ? (
                    <Link className="text-link" href="/flashcards?sheet=signs" prefetch={false}>
                      See every road sign with its meaning
                    </Link>
                  ) : null}
                </details>
              ) : null}

              <div className="chapter__actions">
                <a
                  className="button button--secondary button--sm"
                  href={chapter.href}
                  rel="noreferrer"
                  target="_blank"
                >
                  Read the chapter
                  <span className="chapter__size">PDF, {chapter.fileSize}</span>
                </a>
                {ids.size >= MIN_PRACTICE ? (
                  <Button
                    size="sm"
                    tone="ghost"
                    onClick={() =>
                      focus.start({
                        ids: chapter.questionIds,
                        title: `Chapter ${chapter.number} practice`,
                        smart: true,
                      })
                    }
                  >
                    Practise this chapter
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>

      <section className="more-links" aria-labelledby="more-links-title">
        <h2 id="more-links-title">More from Nova Scotia</h2>
        <ul>
          {links.map((link) => (
            <li key={link.href}>
              <a href={link.href} rel="noreferrer" target="_blank">
                {link.label}
                <ExternalLink aria-hidden="true" />
              </a>
              <span>{link.note}</span>
            </li>
          ))}
        </ul>
      </section>

      {focus.dialog}
      {focus.error ? (
        <p className="form-error" role="alert">
          {focus.error}
        </p>
      ) : null}
    </div>
  );
}
