import type { Metadata } from 'next';
import { pageMeta } from '@/lib/seo';
import '@/styles/projects/projects.css';
import '@/styles/projects/graphic.css';
import GalleryPage from '@/components/pages/galleries/GalleryPage';
import CrumbJsonLd from '@/components/CrumbJsonLd';

export const metadata: Metadata = pageMeta('/projects/graphic/mobile-wallpapers/', {
  title: 'Mobile Wallpapers | Ruchira Edirisinghe',
  description:
    'Free phone wallpapers designed by Ruchira Edirisinghe: space scenes, abstract art and illustrated backgrounds sized for modern phones. View them full size.',
});

export default function MobileWallpapersPage() {
  return <><CrumbJsonLd trail={[{ name: 'Projects', route: '/projects/' }, { name: 'Graphic Projects', route: '/projects/graphic/' }, { name: 'Mobile Wallpapers', route: '/projects/graphic/mobile-wallpapers/' }]} /><GalleryPage slug="mobile-wallpapers" /></>;
}
