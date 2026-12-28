import type { Metadata } from 'next';
import { pageMeta } from '@/lib/seo';
import '@/styles/home/style.css';
import HomeClient from '@/components/HomeClient';

// The start page (/) goes by the name alone, so this one says what it is.
export const metadata: Metadata = pageMeta('/home/', {
  title: 'Portfolio - Ruchira Edirisinghe',
  description:
    'The portfolio of Ruchira Edirisinghe, a UI/UX engineer and game developer. See his product design, web and mobile UI/UX work, development projects and games.',
});

export default function HomePage() {
  return <HomeClient />;
}
