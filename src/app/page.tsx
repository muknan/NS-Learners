import { Suspense } from 'react';
import { HomeClient } from '@/components/home/HomeClient';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { studyCards } from '@/lib/studyCards';

export const dynamic = 'force-static';

export default function HomePage() {
  return (
    <PageWrapper>
      <Suspense fallback={null}>
        <HomeClient flashcardTotal={studyCards.length} />
      </Suspense>
    </PageWrapper>
  );
}
