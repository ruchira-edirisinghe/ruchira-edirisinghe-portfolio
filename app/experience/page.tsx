import type { Metadata } from 'next';
import { pageMeta } from '@/lib/seo';
import '@/styles/experience/expadditional.css';
import '@/styles/experience/experience-inline.css';
import '@/styles/experience/exp-v2.css';
import '@/styles/voices.css';
import '@/styles/signoff.css';
import '@/styles/astro-peek.css';
import ExperienceClient from '@/components/pages/ExperienceClient';
import CrumbJsonLd from '@/components/CrumbJsonLd';

export const metadata: Metadata = pageMeta('/experience/', {
  title: 'UX Engineer & UI/UX Designer Experience - Ruchira Edirisinghe',
  description:
    "Where Ruchira Edirisinghe has worked as a UI/UX engineer, UI/UX designer and game developer in Sri Lanka and worldwide, with his certifications, skills and education.",
});

export default function ExperiencePage() {
  return <><CrumbJsonLd trail={[{ name: 'Experience', route: '/experience/' }]} /><ExperienceClient /></>;
}
