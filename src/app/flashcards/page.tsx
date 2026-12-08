import { FlashcardsClient } from '@/components/flashcards/FlashcardsClient';
import { PageWrapper } from '@/components/layout/PageWrapper';

export const metadata = {
  title: 'Flashcards — NS Learner Test Practice',
  description:
    'Road sign and road rule flashcards for the Nova Scotia learner test: recall the answer, then check, with spaced repeats.',
};

export const dynamic = 'force-static';

export default function FlashcardsPage() {
  return (
    <PageWrapper>
      <FlashcardsClient />
    </PageWrapper>
  );
}
