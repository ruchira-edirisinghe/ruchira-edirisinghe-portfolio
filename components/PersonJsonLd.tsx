import { jsonLd } from '@/lib/jsonld';
import { personGraph } from '@/lib/person';

export default function PersonJsonLd() {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(personGraph) }} />;
}
