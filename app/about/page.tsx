import type { Metadata } from 'next';
import { pageMeta } from '@/lib/seo';
import '@/styles/about/about.css';
import '@/styles/bento-cards.css';
import '@/styles/about/about-v2.css';
import '@/styles/about/github.css';
import '@/styles/voices.css';
import '@/styles/signoff.css';
import '@/styles/astro-peek.css';
import AboutClient from '@/components/pages/AboutClient';
import CrumbJsonLd from '@/components/CrumbJsonLd';

export const metadata: Metadata = pageMeta('/about/', {
  title: 'About Ruchira Edirisinghe - UI/UX Engineer in Sri Lanka',
  description:
    'Get to know Ruchira Edirisinghe, a Sri Lankan UI/UX engineer, creative designer, game developer and vibe coder. Read about my background, my skills and how I work.',
});

export default function AboutPage() {
  return <><CrumbJsonLd trail={[{ name: 'About Me', route: '/about/' }]} /><AboutClient /></>;
}
