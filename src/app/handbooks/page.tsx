import { HandbookClient } from '@/components/handbook/HandbookClient';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { getChapters, getMaterial } from '@/lib/handbook';

export const metadata = {
  title: "Driver's Handbook — NS Learner Test Practice",
  description:
    "The official Nova Scotia Driver's Handbook chapter by chapter: what each covers, key points, and practice for the Class 7 test.",
};

export const dynamic = 'force-static';

export default function HandbooksPage() {
  const links = [
    { id: 'driver-handbook-introduction', note: 'Recent rule changes are listed here.' },
    { id: 'driver-handbook-index', note: 'Look up a topic by name.' },
    { id: 'gdl-overview', note: 'Learner, newly licensed, then full licence.' },
    { id: 'demerit-points', note: 'How points work for new drivers.' },
    { id: 'road-test-class-5', note: 'The next step after your learner’s licence.' },
  ].flatMap(({ id, note }) => {
    const material = getMaterial(id);
    return material
      ? [{ label: material.label.replace(' - ', ': '), href: material.href, note }]
      : [];
  });

  return (
    <PageWrapper>
      <HandbookClient
        chapters={getChapters()}
        links={links}
        testPage={getMaterial('class-7-knowledge-test')?.href ?? ''}
      />
    </PageWrapper>
  );
}
