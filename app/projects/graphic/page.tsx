import type { Metadata } from 'next';
import { pageMeta } from '@/lib/seo';
import '@/styles/projects/projects.css';
import '@/styles/projects/projects-index.css';
import '@/styles/projects/graphic.css';
import GraphicProjectsClient from '@/components/pages/GraphicProjectsClient';
import CrumbJsonLd from '@/components/CrumbJsonLd';

export const metadata: Metadata = pageMeta('/projects/graphic/', {
  title: 'Graphic Designer in Sri Lanka - Ruchira Edirisinghe',
  description:
    'Creative and graphic design work by Ruchira Edirisinghe, a creative designer in Sri Lanka, including logos, brand identities, event posters, digital artwork and phone wallpapers.',
});

export default function GraphicProjectsPage() {
  return <><CrumbJsonLd trail={[{ name: 'Projects', route: '/projects/' }, { name: 'Graphic Projects', route: '/projects/graphic/' }]} /><GraphicProjectsClient /></>;
}
