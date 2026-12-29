import type { Metadata } from 'next';
import { pageMeta } from '@/lib/seo';
import '@/styles/contact/contact.css';
import '@/styles/contact/contact-v2.css';
import ContactClient from '@/components/pages/ContactClient';
import CrumbJsonLd from '@/components/CrumbJsonLd';

export const metadata: Metadata = pageMeta('/contact/', {
  title: 'Hire a UI/UX Engineer & Game Developer - Ruchira Edirisinghe',
  description:
    'Get in touch with Ruchira Edirisinghe in Sri Lanka about a UI/UX, web or game project, a role or a collaboration, anywhere in the world. Email, WhatsApp, LinkedIn and more.',
});

export default function ContactPage() {
  return <><CrumbJsonLd trail={[{ name: 'Contact', route: '/contact/' }]} /><ContactClient /></>;
}
