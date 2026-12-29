import { PAGES, PERSON, SITE_URL } from './site';

// schema.org Person + WebSite, on every page of the website and on the
// 3D start page (world/vite.config.mjs). This is what lets
// Google treat the site and the profiles in `sameAs` as one person when someone
// searches the name, and is the groundwork for a knowledge panel.
const PERSON_ID = `${SITE_URL}/#person`;

export const personGraph = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Person',
      '@id': PERSON_ID,
      name: PERSON.name,
      givenName: 'Ruchira',
      familyName: 'Edirisinghe',
      url: `${SITE_URL}/`,
      image: SITE_URL + PERSON.image,
      jobTitle: PERSON.occupations,
      description: PERSON.description,
      hasOccupation: PERSON.occupations.map((name) => ({ '@type': 'Occupation', name, occupationLocation: { '@type': 'Country', name: PERSON.country } })),
      email: `mailto:${PERSON.email}`,
      nationality: { '@type': 'Country', name: PERSON.country },
      address: { '@type': 'PostalAddress', addressCountry: 'LK' },
      alumniOf: { '@type': 'CollegeOrUniversity', name: PERSON.alumniOf },
      worksFor: PERSON.worksFor.map((name) => ({ '@type': 'Organization', name })),
      knowsAbout: PERSON.knowsAbout,
      makesOffer: PERSON.services.map((name) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name, areaServed: [{ '@type': 'Country', name: PERSON.country }, 'Worldwide'] } })),
      sameAs: PERSON.sameAs,
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: PERSON.name,
      alternateName: ['Ruchira Edirisinghe Portfolio', 'ruchiraedirisinghe.com'],
      inLanguage: 'en',
      publisher: { '@id': PERSON_ID },
      about: { '@id': PERSON_ID },
    },
  ],
};

/** The start page is the profile itself, and says which pages it leads to. */
export const startGraph = {
  '@context': 'https://schema.org',
  '@graph': [
    ...personGraph['@graph'],
    {
      '@type': 'ProfilePage',
      '@id': `${SITE_URL}/#profilepage`,
      url: `${SITE_URL}/`,
      name: `${PERSON.name} - ${PERSON.jobTitle}`,
      isPartOf: { '@id': `${SITE_URL}/#website` },
      mainEntity: { '@id': PERSON_ID },
      description: PERSON.description,
      primaryImageOfPage: SITE_URL + PERSON.image,
    },
    {
      '@type': 'ItemList',
      '@id': `${SITE_URL}/#pages`,
      name: 'Pages',
      itemListElement: PAGES.map((p, i) => ({ '@type': 'SiteNavigationElement', position: i + 1, name: p.name, description: p.about, url: SITE_URL + p.route })),
    },
  ],
};

/** Where a page sits: Home > (Projects >) the page. */
export const crumbGraph = (trail: { name: string; route: string }[]) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [{ name: 'Home', route: '/' }, ...trail].map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.name, item: SITE_URL + p.route })),
});
