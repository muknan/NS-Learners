import { PageWrapper } from '@/components/layout/PageWrapper';
import { ProgressClient } from '@/components/progress/ProgressClient';

export const metadata = {
  title: 'Your progress — NS Learner Test Practice',
  description: 'How ready you are for each part, your weakest subjects, and the questions to fix.',
};

export default function ProgressPage() {
  return (
    <PageWrapper>
      <ProgressClient />
    </PageWrapper>
  );
}
