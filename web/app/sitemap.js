import { SITE } from '../lib/site';
import { AFTERCARE } from '../lib/content';
import { guideParams } from '../components/ServiceGuidePage';

export const revalidate = 3600;

export default async function sitemap() {
  const now = new Date();
  const fixed = ['', '/tattoos', '/piercing', '/permanent-makeup', '/prices', '/book', '/visit', '/faq', '/aftercare', '/rewards'];
  const guides = [
    ...(await guideParams('piercing')).map((p) => `/piercing/${p.slug}`),
    ...(await guideParams('pmu')).map((p) => `/permanent-makeup/${p.slug}`),
  ];
  const care = Object.keys(AFTERCARE).map((k) => `/aftercare/${k}`);
  return [...fixed, ...guides, ...care].map((path) => ({ url: `${SITE.url}${path}`, lastModified: now, changeFrequency: path === '/prices' ? 'weekly' : 'monthly', priority: path === '' ? 1 : 0.7 }));
}
