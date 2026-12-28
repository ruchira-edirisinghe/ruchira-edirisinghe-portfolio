import { jsonLd } from '@/lib/jsonld';
import { crumbGraph } from '@/lib/person';

/** The page's place in the site, which search engines show above its title. */
export default function CrumbJsonLd({ trail }: { trail: { name: string; route: string }[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(crumbGraph(trail)) }} />;
}
