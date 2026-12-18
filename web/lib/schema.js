import { SITE } from './site';

/** schema.org data. Google and AI assistants read this to understand the business, prices and answers. */
export function businessSchema(services = []) {
  const a = SITE.address;
  return {
    '@context': 'https://schema.org',
    '@type': ['TattooParlor', 'BeautySalon'],
    '@id': `${SITE.url}/#studio`,
    name: SITE.name,
    description: SITE.tagline,
    url: SITE.url,
    image: `${SITE.url}/images/custom-tattoo-1.jpg`,
    logo: `${SITE.url}/images/logo.jpg`,
    ...(SITE.phone ? { telephone: SITE.phone } : {}),
    address: { '@type': 'PostalAddress', streetAddress: a.street, addressLocality: a.locality, addressRegion: a.region, postalCode: a.postalCode, addressCountry: a.country },
    ...(SITE.geo ? { geo: { '@type': 'GeoCoordinates', latitude: SITE.geo.lat, longitude: SITE.geo.lng } } : {}),
    hasMap: SITE.mapsUrl,
    openingHoursSpecification: [{
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      opens: SITE.hours.opens,
      closes: SITE.hours.closes,
    }],
    areaServed: { '@type': 'City', name: 'Bengaluru' },
    paymentAccepted: 'UPI, Credit Card, Debit Card, Cash',
    currenciesAccepted: 'INR',
    priceRange: '₹₹',
    sameAs: [SITE.instagram],
    ...(services.length ? {
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: 'Services and prices',
        itemListElement: services.filter((s) => s.kind === 'service').map((s) => ({
          '@type': 'Offer',
          price: s.price,
          priceCurrency: 'INR',
          itemOffered: { '@type': 'Service', name: s.name },
        })),
      },
    } : {}),
  };
}

export const faqSchema = (faqs) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
});

export const breadcrumbSchema = (items) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE.url}${path}` })),
});

export const serviceSchema = (s, description) => ({
  '@context': 'https://schema.org',
  '@type': 'Service',
  name: s.name,
  description,
  provider: { '@id': `${SITE.url}/#studio` },
  areaServed: { '@type': 'City', name: 'Bengaluru' },
  offers: { '@type': 'Offer', price: s.price, priceCurrency: 'INR' },
});
