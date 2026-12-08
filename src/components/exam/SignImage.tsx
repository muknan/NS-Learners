'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import type { Question } from '@/types/exam';

const FALLBACK = '/signs/_unknown.svg';
/** Pictures that have loaded and decoded in this tab, so they can show in the same frame. */
const ready = new Set<string>();
/** Loads in flight, held so they aren't collected before they finish. */
const loading = new Map<string, HTMLImageElement>();

/**
 * Starts loading the pictures a learner is about to see (the next questions or cards), so each
 * one is already there when its question appears instead of arriving a moment later.
 */
export function preloadImages(urls: readonly (string | null | undefined)[]): void {
  if (typeof window === 'undefined') return;
  for (const url of urls) {
    if (!url || ready.has(url) || loading.has(url)) continue;
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    loading.set(url, img);
    const done =
      typeof img.decode === 'function'
        ? img.decode()
        : new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = reject;
          });
    done
      .then(() => ready.add(url))
      .catch(() => {})
      .finally(() => loading.delete(url));
  }
}

export function SignImage({
  question,
  compact = false,
}: {
  question: Question;
  compact?: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);

  if (!question.image) {
    return null;
  }
  const src = failed === question.image ? FALLBACK : question.image;

  return (
    <figure
      className={compact ? 'sign-figure sign-figure--compact' : 'sign-figure'}
      data-testid="sign-image"
    >
      {/* A new element per picture: reusing one kept the last picture on screen until the next
          had downloaded, under the next question's words. */}
      <Picture
        alt={question.imageAlt ?? 'Road sign for this question'}
        compact={compact}
        key={src}
        onError={() => setFailed(question.image ?? null)}
        src={src}
      />
    </figure>
  );
}

function Picture({
  src,
  alt,
  compact,
  onError,
}: {
  src: string;
  alt: string;
  compact: boolean;
  onError: () => void;
}) {
  const ref = useRef<HTMLImageElement>(null);
  // Hidden (its space kept) until it has loaded, so a half-drawn picture never shows.
  const [shown, setShown] = useState(() => ready.has(src));

  useLayoutEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth > 0) setShown(true);
  }, []);

  return (
    // eslint-disable-next-line @next/next/no-img-element -- Native img avoids SVG rendering issues in static export.
    <img
      alt={alt}
      className={shown ? undefined : 'is-loading'}
      decoding={compact ? 'async' : 'sync'}
      height={compact ? 96 : 320}
      loading={compact ? 'lazy' : 'eager'}
      onError={onError}
      onLoad={() => {
        ready.add(src);
        setShown(true);
      }}
      ref={ref}
      src={src}
      width={compact ? 96 : 320}
    />
  );
}
