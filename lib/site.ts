// Single source for who the site is about and where it lives, so the metadata,
// robots.txt, sitemap.xml and the JSON-LD Person all say the same thing.

// Deployed origin - set NEXT_PUBLIC_SITE_URL at build time (e.g. in Vercel's
// env vars) when the site moves to a custom domain; every absolute URL follows it.
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://ruchiraedirisinghe.com'
).replace(/\/+$/, '');

// Year shown in the footer copyright. Read when the page renders (at build time
// for the static pages), so the footer never needs a manual edit in January.
export const COPYRIGHT_YEAR = new Date().getFullYear();

/** The main pages, in the order they are offered. The start page links to them all. */
export const PAGES = [
  { name: 'About Me', route: '/about/', about: 'Background, skills and tools, and how I approach designing and building products.' },
  { name: 'Experience', route: '/experience/', about: 'Where I have worked, with certifications, skills and education.' },
  { name: 'Projects', route: '/projects/', about: 'UI/UX case studies, web products, games and graphic design.' },
  { name: 'Development Projects', route: '/projects/development/', about: 'Apps, websites and games, designed and built.' },
  { name: 'Graphic Projects', route: '/projects/graphic/', about: 'Logos, event posters, artwork and wallpapers.' },
  { name: 'Contact', route: '/contact/', about: 'Email, WhatsApp, LinkedIn and more.' },
  { name: 'Quick Links', route: '/links/', about: 'Every way to reach me in one place.' },
] as const;

export const PERSON = {
  name: 'Ruchira Edirisinghe',
  jobTitle: 'UI/UX Engineer & Game Developer',
  description: 'Ruchira Edirisinghe is a Sri Lankan UI/UX engineer, UI/UX designer and game developer who designs and builds web and mobile products and games.',
  email: 'hello@ruchiraedirisinghe.com',
  image: '/Images/mynew.png?v=2',
  country: 'Sri Lanka',
  occupations: ['UI/UX Engineer', 'UI/UX Designer', 'UX Engineer', 'Game Developer', 'Creative Designer', 'Graphic Designer', 'Vibe Coder'],
  alumniOf: 'University of Plymouth',
  worksFor: ['FunExtreme Technology LLC', 'Techwire Lanka'],
  knowsAbout: [
    'UI/UX Design',
    'UX Engineering',
    'Product Design',
    'Creative Design',
    'Vibe Coding',
    'Front-end Development',
    'Next.js',
    'React',
    'Unity',
    'Game Development',
    'Graphic Design',
    'Computer Security',
  ],
  /** What can be hired for, anywhere in the world. */
  services: ['UI/UX design', 'UX engineering', 'Game development', 'Web and app development', 'Creative and graphic design'],
  // Profiles that are Ruchira's own - this is the `sameAs` list Google uses to
  // tie the site and the social accounts to one person.
  sameAs: [
    'https://www.linkedin.com/in/ruchiraedirisinghe/',
    'https://github.com/ruchira-edirisinghe',
    'https://www.behance.net/ruchiraedirisinghe',
    'https://www.instagram.com/ruchii_zzz/',
    'https://www.youtube.com/@zenitrongaming',
    'https://www.twitch.tv/zenitrongaminglive',
    'https://www.tiktok.com/@zenitrongaming',
  ],
} as const;
