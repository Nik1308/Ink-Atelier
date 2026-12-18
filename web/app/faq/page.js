import { CATEGORIES, GENERAL_FAQS } from '../../lib/content';
import Faq from '../../components/Faq';

export const metadata = {
  title: 'Questions About Tattoos, Piercing & PMU | Ink Atelier, Bengaluru',
  description: 'Answers about prices, pain, healing, age rules, booking and payment at Ink Atelier, HSR Layout, Bengaluru.',
  alternates: { canonical: '/faq' },
};

export default function FaqPage() {
  return (
    <div className="wrap" style={{ padding: '40px 0' }}>
      <h1>Questions</h1>
      <Faq title="Visiting and booking" items={GENERAL_FAQS} />
      {Object.values(CATEGORIES).map((c) => <Faq key={c.path} title={c.short} items={c.faqs} />)}
    </div>
  );
}
