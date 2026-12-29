import type { Metadata } from 'next';
import { pageMeta } from '@/lib/seo';
import '@/styles/projects/projects.css';
import '@/styles/projects/projects-index.css';
import DevelopmentProjectsClient from '@/components/pages/DevelopmentProjectsClient';
import CrumbJsonLd from '@/components/CrumbJsonLd';

export const metadata: Metadata = pageMeta('/projects/development/', {
  title: 'Game & App Developer in Sri Lanka - Ruchira Edirisinghe',
  description:
    'UI/UX case studies, full-stack products, and web and Unity games you can play, all designed and built by Ruchira Edirisinghe, a game developer and UI/UX engineer in Sri Lanka.',
});

export default function DevelopmentProjectsPage() {
  return <><CrumbJsonLd trail={[{ name: 'Projects', route: '/projects/' }, { name: 'Development Projects', route: '/projects/development/' }]} /><DevelopmentProjectsClient /></>;
}
