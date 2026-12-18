import React, { useEffect, useState } from 'react';
import { api, rupees } from '../api';
import { Panel, Stat } from './ui';

/** The owner's "today at a glance": yesterday's takings, today's diary, and what needs attention. */
export default function MorningSummary() {
  const [live, setLive] = useState(null);
  useEffect(() => { api.get('/agents/digest/today').then(setLive).catch(() => setLive(null)); }, []);
  if (!live) return null;
  const { data, highlights, aiNote: note } = live;
  const y = data.yesterday;
  const change = y.sameDayLastWeek ? Math.round(((y.revenue - y.sameDayLastWeek) / y.sameDayLastWeek) * 100) : null;
  return (
    <Panel title="Today at a glance" className="mb-6">
      <div className="space-y-4">
        {note && <p className="text-white/90">{note}</p>}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Stat label="Yesterday's takings" value={rupees(y.revenue)} />
          <Stat label="Bills yesterday" value={`${y.bills}${change !== null ? ` · ${change >= 0 ? '+' : ''}${change}% vs last week` : ''}`} />
          <Stat label="Appointments today" value={`${data.today.appointments}${data.today.firstAt ? ` · first ${data.today.firstAt}` : ''}`} />
          <Stat label="Not confirmed" value={data.today.unconfirmed} tone={data.today.unconfirmed ? 'warn' : undefined} />
        </div>
        {data.today.onLeave.length > 0 && <p className="text-sm text-white/70">On leave today: {data.today.onLeave.join(', ')}</p>}
        {highlights.length > 0 ? (
          <div>
            <h3 className="font-semibold mb-1">Needs you</h3>
            <ul className="list-disc pl-5 text-sm space-y-0.5">{highlights.map((h) => <li key={h}>{h}</li>)}</ul>
          </div>
        ) : <p className="text-sm text-emerald-200">Nothing needs you right now.</p>}
        <p className="text-xs text-white/50">Points clients can still use: {data.loyaltyLiability.toLocaleString('en-IN')} (worth {rupees(data.loyaltyLiability)}).</p>
      </div>
    </Panel>
  );
}
