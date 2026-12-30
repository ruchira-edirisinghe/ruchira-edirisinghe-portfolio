'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { watchPace } from '@/lib/lite';

/** Watches how smoothly each page runs for its first seconds, so that a machine it is too much for gets the light version (lib/lite.ts). */
export default function PaceWatch() {
  const path = usePathname();
  useEffect(() => watchPace(() => { void import('@/lib/cosmic/lite-sky').then((m) => m.sky()); }), [path]);
  return null;
}
