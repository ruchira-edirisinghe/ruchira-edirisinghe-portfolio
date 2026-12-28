import type { CSSProperties, ReactNode } from 'react';
import { BRAND } from '@/lib/brand-marks';

/* The brand-tinted bento cards from Quick Links (profiles, Zenitron Gaming
   channels), shared with the About page's gaming section. Styles:
   styles/bento-cards.css. Outside links - components/ExternalGuard asks first. */

export { BRAND };

export interface Channel { id: keyof typeof BRAND; name: string; handle: string; href: string; color: string; stat: string; unit: string; kind: string; cta?: string; live?: boolean }
export const ZEN_CHANNELS: Channel[] = [
  { id: 'youtube', name: 'YouTube', handle: '@zenitrongaming', href: 'https://www.youtube.com/@zenitrongaming', color: '#ff4040', stat: '410+', unit: 'subscribers', kind: 'Videos', cta: 'Subscribe' },
  { id: 'tiktok', name: 'TikTok', handle: '@zenitrongaming', href: 'https://www.tiktok.com/@zenitrongaming', color: '#25f4ee', stat: '1.1K+', unit: 'followers', kind: 'Clips' },
  { id: 'facebook', name: 'Facebook', handle: '@zenitrongaming', href: 'https://www.facebook.com/gaming/zenitrongaming', color: '#4b93ff', stat: '430+', unit: 'followers', kind: 'Gaming', live: true },
  { id: 'twitch', name: 'Twitch', handle: '@zenitrongaminglive', href: 'https://www.twitch.tv/zenitrongaminglive', color: '#a970ff', stat: '19', unit: 'followers', kind: 'Streams', live: true },
  { id: 'kick', name: 'Kick', handle: '@zenitrongaminglive', href: 'https://kick.com/zenitrongaminglive', color: '#53fc18', stat: '28', unit: 'followers', kind: 'Streams', live: true },
];

const ARROW = <path d="M7 17 17 7M8 7h9v9" />;
const Svg = ({ children, className = 'ql-i' }: { children: ReactNode; className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">{children}</svg>
);
const Brand = ({ id, className }: { id: keyof typeof BRAND; className: string }) => (
  // Kick's mark is drawn on a 512 grid; every other one on 24.
  <svg className={className} viewBox={id === 'kick' ? '0 0 512 512' : '0 0 24 24'} aria-hidden="true"><path d={BRAND[id]} /></svg>
);
const tint = (c: string) => ({ '--c': c }) as CSSProperties;

/** One card of a bento grid: brand-tinted, its mark oversized in the corner.
    Wide cards end in a white pill; the paired ones carry an arrow or a Live tag. */
export function BentoCard({ id, name, href, color, note, sub, cta, live, label }: {
  id: keyof typeof BRAND; name: string; href: string; color: string;
  note: string; sub: string; cta?: string; live?: boolean; label: string;
}) {
  return (
    <li className={cta ? 'is-wide' : undefined}>
      <a href={href} target="_blank" rel="noopener noreferrer" style={tint(color)} aria-label={label}>
        <Brand id={id} className="ql-soc-mark" />
        <span className="ql-soc-ico"><Brand id={id} className="ql-b" /></span>
        <span className="ql-soc-txt">
          <span className="ql-soc-note">{note}</span>
          <b>{name}</b>
          <span>{sub}</span>
        </span>
        {cta
          ? <span className="ql-soc-cta">{cta}<Svg>{ARROW}</Svg></span>
          : live
            ? <span className="ql-live"><i />Live</span>
            : <Svg className="ql-i ql-go">{ARROW}</Svg>}
      </a>
    </li>
  );
}
