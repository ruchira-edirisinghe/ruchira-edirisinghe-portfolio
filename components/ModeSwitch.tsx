'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Box, Globe } from 'lucide-react';
import { BASE } from '@/lib/base';
import '@/styles/mode-switch.css';

/** The world of the 3D site that holds the same things as a page. */
function worldFor(path: string) {
  const p = path.replace(/\/+$/, '');
  if (p.startsWith('/about')) return 'library';
  if (p.startsWith('/experience')) return 'sea';
  if (p.startsWith('/projects/graphic')) return 'gallery';
  if (p.startsWith('/projects/development')) return 'ice';
  if (p.startsWith('/contact') || p.startsWith('/links')) return 'signal';
  return 'station';
}

/**
 * "Website | 3D world", in the top bar of every page. It folds to its two
 * icons once the page is scrolled. When a page is shown over the 3D world
 * (world/ui.ts) the world has its own, so this one stays away.
 */
export default function ModeSwitch() {
  const path = usePathname();
  const [small, setSmall] = useState(false);
  const [inWorld, setInWorld] = useState(false);

  useEffect(() => { setInWorld(window.self !== window.top); }, []);
  useEffect(() => {
    const onScroll = () => setSmall(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [path]);

  if (inWorld) return null;
  return (
    <nav className={`msw msw-site${small ? ' is-min' : ''}`} aria-label="How you are looking around">
      <button type="button" className="is-on" aria-current="page" aria-label="Website" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
        <Globe aria-hidden="true" />
        <span>Website</span>
      </button>
      <a href={`${BASE}/?go=1&at=${worldFor(path)}`} aria-label="3D world">
        <Box aria-hidden="true" />
        <span>3D world</span>
      </a>
    </nav>
  );
}
