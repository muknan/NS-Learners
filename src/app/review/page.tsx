import Link from 'next/link';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { RedirectTo } from '@/components/layout/RedirectTo';

export const metadata = {
  title: 'Your progress — NS Learner Test Practice',
  robots: { index: false },
};

/** Review moved into Progress. Old bookmarks and installed apps land here and move on. */
export default function ReviewPage() {
  return (
    <PageWrapper>
      <RedirectTo href="/progress/" />
      <p className="page-status">
        Review is now part of <Link href="/progress/">Your progress</Link>.
      </p>
    </PageWrapper>
  );
}
