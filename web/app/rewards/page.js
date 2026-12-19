import Link from 'next/link';
import Faq from '../../components/Faq';
import { getLoyalty, pct, pointsFor, rupees, times } from '../../lib/loyalty';

export const revalidate = 300;
export const metadata = {
  title: 'Loyalty Points & Rewards | Ink Atelier, Bengaluru',
  description: 'How Ink Atelier loyalty points work: what you earn on every visit, how to use points on your bill, tiers, birthday and referral bonuses.',
  alternates: { canonical: '/rewards' },
};

/**
 * How the loyalty programme works, built from the studio's live settings: change a number in the studio
 * system and this page changes with it.
 */
export default async function Rewards() {
  const l = await getLoyalty();
  if (!l.enabled) {
    return (
      <section className="wrap" style={{ padding: '40px 0' }}>
        <h1>Rewards</h1>
        <p className="answer" style={{ color: 'var(--ink-2)', maxWidth: '62ch' }}>
          Our loyalty programme is paused for now. Points you already have are safe; ask us at the studio or on WhatsApp if you have any questions.
        </p>
      </section>
    );
  }
  const tiers = l.tiers;
  const example = 5000;
  const examplePts = pointsFor(example, l);
  const perHundred = pointsFor(100, l);
  const redeemValue = l.redeemMinPoints * l.pointValue;
  const bonuses = [
    l.firstVisitBonus > 0 && ['Welcome bonus', `${l.firstVisitBonus} points on your first bill with us.`],
    l.newCategoryBonus > 0 && ['Try something new', `${l.newCategoryBonus} points the first time you have a different kind of service, for example your first piercing after a tattoo.`],
    l.birthdayMultiplier > 1 && ['Birthday month', `${times(l.birthdayMultiplier)}× points on every bill in the month of your birthday. Tell us your date of birth to get it.`],
    l.referralBonus > 0 && ['Bring a friend', `When a friend you refer pays their first bill of ${rupees(l.referralMinBill)} or more, you both get ${l.referralBonus} points${l.referralYearlyCap ? ` (up to ${l.referralYearlyCap} friends a year)` : ''}. Ask them to give your name or number when they come in.`],
  ].filter(Boolean);
  const faqs = [
    ['How do I check my points?', 'Your balance is in the WhatsApp message with each invoice. You can also ask us at the studio or on WhatsApp at any time.'],
    ['Are points worked out on the price with GST?', 'Points are worked out on the bill before GST, and not on any part paid with points.'],
    ['When can I use the points I earn?', `${l.pendingDays > 0 ? `Points can be used ${l.pendingDays} day${l.pendingDays === 1 ? '' : 's'} after the visit they were earned on.` : 'Straight away.'} You can then use them on any later bill.`],
    ['Do points expire?', l.expiryMonths > 0 ? `Yes, unused points expire ${l.expiryMonths} months after you earn them. We send a WhatsApp reminder before any points expire, and the oldest points are always used first.` : 'No, your points do not expire.'],
    ['Can I exchange points for cash?', 'No. Points can only be used as a discount on your bill at Ink Atelier.'],
    ['What happens to points if a bill is refunded?', 'Points earned on a refunded bill, or the part of it that was refunded, are taken back.'],
  ];

  return (
    <section className="wrap" style={{ padding: '40px 0' }}>
      <p className="eyebrow">Ink Atelier rewards</p>
      <h1>Loyalty points</h1>
      <p className="answer" style={{ color: 'var(--ink-2)', maxWidth: '62ch' }}>
        Every visit earns you points worth {pct(l.earnPercent)} of your bill, and you can use them to pay for part of a later visit.
        There is nothing to sign up for: you start earning on your first bill.
      </p>

      <div className="section">
        <h2>How it works</h2>
        <ol className="steps">
          <li><strong>Earn.</strong> Get {pct(l.earnPercent)} back as points on every bill: {perHundred} point{perHundred === 1 ? '' : 's'} for every ₹100 you spend (before GST). A {rupees(example)} bill earns {examplePts} points{l.pointValue !== 1 ? `, worth ${rupees(examplePts * l.pointValue)}` : ''}.</li>
          <li><strong>Wait {l.pendingDays > 0 ? `${l.pendingDays} day${l.pendingDays === 1 ? '' : 's'}` : 'no time'}.</strong> {l.pendingDays > 0 ? 'Points become ready to use a few days after your visit.' : 'Points are ready to use straight away.'}</li>
          <li><strong>Use them.</strong> Each point takes {rupees(l.pointValue)} off your bill. Use them once you have {l.redeemMinPoints} points ({rupees(redeemValue)}), on up to {l.redeemMaxPctOfBill}% of a bill. Just ask at the counter when you pay.</li>
          {l.expiryMonths > 0 && <li><strong>Keep them fresh.</strong> Points last {l.expiryMonths} months from when you earn them. We remind you on WhatsApp before any expire.</li>}
        </ol>
      </div>

      {tiers.length > 1 && (
        <div className="section">
          <h2>Tiers</h2>
          <p className="muted" style={{ maxWidth: '62ch' }}>
            The more you visit, the faster you earn. Your tier goes up as soon as your spend over the last 12 months (before GST) reaches the next level.
            Once a year we check again; if you are below your tier&apos;s level, you move down one tier.
          </p>
          <table className="prices" style={{ marginTop: 16 }}>
            <thead><tr><th scope="col">Tier</th><th scope="col">Spend in the last 12 months</th><th scope="col" className="num">Points earned</th></tr></thead>
            <tbody>
              {tiers.map((t, i) => (
                <tr key={t.name}>
                  <td><strong>{t.name}</strong></td>
                  <td>{i === 0 ? 'Everyone starts here' : `${rupees(t.minSpend)} or more`}</td>
                  <td className="num">{pct(l.earnPercent * t.multiplier)} back{t.multiplier !== 1 ? ` (${times(t.multiplier)}×)` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {bonuses.length > 0 && (
        <div className="section">
          <h2>Bonus points</h2>
          <div className="cards" style={{ marginTop: 8 }}>
            {bonuses.map(([title, text]) => (
              <div key={title} className="card"><div className="body"><h3>{title}</h3><p className="muted">{text}</p></div></div>
            ))}
          </div>
        </div>
      )}

      <Faq items={faqs} title="Questions about points" />
      <p className="muted small">
        These are the rules in use today and may change; points you have already earned keep their value. Questions? Message us or <Link href="/visit">visit the studio</Link>.
      </p>
    </section>
  );
}
