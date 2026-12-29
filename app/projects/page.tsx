import type { Metadata } from 'next';
import { pageMeta } from '@/lib/seo';
import '@/styles/projects/projects.css';
import '@/styles/projects/projects-hub.css';
import ProjectsHubClient from '@/components/pages/ProjectsHubClient';
import CrumbJsonLd from '@/components/CrumbJsonLd';

export const metadata: Metadata = pageMeta('/projects/', {
  title: 'UI/UX, Web & Game Projects - Ruchira Edirisinghe, Sri Lanka',
  description:
    'Explore the work of Sri Lankan UI/UX designer and game developer Ruchira Edirisinghe, from UI/UX case studies and full-stack web products to games and graphic design projects.',
});

export default function ProjectsPage() {
  return <><CrumbJsonLd trail={[{ name: 'Projects', route: '/projects/' }]} /><ProjectsHubClient /></>;
}
