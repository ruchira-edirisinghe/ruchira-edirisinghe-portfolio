import type { Metadata } from 'next';
import { pageMeta } from '@/lib/seo';
import '@/styles/home/style.css';
import HomeClient from '@/components/HomeClient';

// The start page (/) goes by the name alone, so this one says what it is.
export const metadata: Metadata = pageMeta('/home/', {
  title: 'UI/UX Designer & Engineer in Sri Lanka - Ruchira Edirisinghe',
  description:
    'The portfolio of Ruchira Edirisinghe, a Sri Lankan UI/UX designer, UX engineer, game developer and vibe coder working worldwide. See his web and mobile UI/UX work, apps and games.',
});

export default function HomePage() {
  return <HomeClient />;
}
