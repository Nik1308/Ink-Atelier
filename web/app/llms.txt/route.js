import { SITE, fullAddress } from '../../lib/site';
import { getServices, inr } from '../../lib/catalog';
import { AFTERCARE, CATEGORIES, GENERAL_FAQS } from '../../lib/content';

export const revalidate = 3600;

/** A plain-text summary for AI assistants (llms.txt), so they describe the studio accurately. */
export async function GET() {
  const services = await getServices();
  const group = (cat) => services.filter((s) => s.category === cat).map((s) => `- ${s.name}: ${!(s.price > 0) ? 'price on consultation (depends on the design)' : `${/per piece|custom/i.test(s.name) ? 'from ' : ''}${inr(s.price)}`}`).join('\n');
  const body = `# ${SITE.name}

> ${SITE.tagline}. Custom tattoos, needle piercing and permanent makeup (microblading, powder brows, lip blush).

- Address: ${fullAddress()}
- Hours: ${SITE.hours.label}
${SITE.phone ? `- Phone / WhatsApp: ${SITE.phone}\n` : ''}- Booking: ${SITE.url}/book (chat assistant books appointments) or WhatsApp
- Payment: ${SITE.payment}. No online payment.
- Instagram: ${SITE.instagram}

## Prices (INR, including GST)
### Tattoo
${group('tattoo')}
### Piercing
${group('piercing')}
### Jewellery
${group('jewelry')}
### Permanent makeup
${group('pmu')}

## Pages
${Object.values(CATEGORIES).map((c) => `- [${c.short}](${SITE.url}${c.path}): ${c.answer}`).join('\n')}
${Object.entries(AFTERCARE).map(([k, a]) => `- [${a.title}](${SITE.url}/aftercare/${k}): ${a.answer}`).join('\n')}
- [Prices](${SITE.url}/prices)
- [Visit](${SITE.url}/visit)

## Common questions
${GENERAL_FAQS.map(([q, a]) => `- ${q} ${a}`).join('\n')}
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
