import nextDynamic from 'next/dynamic';
import { Suspense } from 'react';
import { questions } from '@/lib/questions';

export const metadata = {
  title: 'Practice Exam — NS Learner Test Practice',
  description:
    'Take a timed Nova Scotia Class 7 learner test practice exam with instant or end-of-exam feedback.',
};

export const dynamic = 'force-static';

const ExamClient = nextDynamic(() =>
  import('@/components/exam/ExamClient').then((module) => module.ExamClient),
);

export default function ExamPage() {
  return (
    <main id="main-content" className="exam-page-shell">
      <Suspense fallback={<ExamLoadingFallback />}>
        <ExamClient questions={questions} />
      </Suspense>
    </main>
  );
}

function ExamLoadingFallback() {
  return (
    <p className="page-status" role="status">
      Getting your questions ready…
    </p>
  );
}
