import Link from 'next/link';

export function Footer() {
  return (
    <footer className="site-footer">
      <p>
        An unofficial study aid. The official{' '}
        <Link href="/handbooks" prefetch={false}>
          Nova Scotia Driver&apos;s Handbook
        </Link>{' '}
        is always the final word. Your progress stays in this browser: no account, no tracking.
      </p>
    </footer>
  );
}
