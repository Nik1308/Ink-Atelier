import React, { useCallback, useEffect, useState } from 'react';
import { api, refreshCounts } from '../api';
import { Badge, Button, ErrorBox, MoreMenu, Notice, Panel, Pills, SectionTabs } from '../components/ui';
import { formatPhone, telHref } from '../components/PhoneInput';
import MessageLog from '../components/MessageLog';

const KIND = {
  lapsed: 'Not seen in a while',
  pmu_refresh: 'PMU refresh due',
  birthday: 'Birthday',
  touchup_not_booked: 'Touch-up not booked',
  no_show: 'Missed appointment',
  cancelled: 'Cancelled, not rebooked',
};
const STATUS_TONE = { pending: 'warn', sent: 'info', called: 'info', booked: 'ok', dismissed: 'neutral' };
const OUTCOMES = [
  ['booked', 'Booked'],
  ['later', 'Call back later'],
  ['no_answer', 'No answer'],
  ['not_interested', 'Not interested'],
];

/** The retention agent's list: who to message or call, why, and what to say. */
export default function FollowUpsTab({ role }) {
  const canSend = role === 'admin' || role === 'manager';
  const [section, setSection] = useState('todo');
  const [history, setHistory] = useState('sent');
  const status = section === 'todo' ? 'pending' : history;
  const [pendingCount, setPendingCount] = useState(0);
  const [rows, setRows] = useState(null);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const PER_PAGE = 10;

  const load = useCallback(async () => {
    setError(null);
    try {
      const r = await api.get(`/retention/follow-ups?status=${status}&page=${page}&pageSize=${PER_PAGE}`);
      // Dealing with the last item on a page leaves it empty: step back a page.
      if (!r.rows.length && page > 1) { setPage(page - 1); return; }
      setRows(r.rows); setTotal(r.total);
      if (status === 'pending') { setPendingCount(r.total); refreshCounts(); }
      else api.get('/retention/follow-ups?status=pending&page=1&pageSize=1').then((x) => setPendingCount(x.total)).catch(() => {});
      if (canSend) setStats(await api.get('/retention/stats'));
    } catch (e) { setError(e); }
  }, [status, canSend, page]);
  useEffect(() => { load(); }, [load]);

  const act = async (id, path, body, message) => {
    setBusy(id);
    try { await api.post(`/retention/follow-ups/${id}/${path}`, body); setNotice(message); await load(); } catch (e) { setError(e); } finally { setBusy(null); }
  };
  const run = async () => {
    setBusy('run');
    try { const r = await api.post('/retention/run'); setNotice(r.created ? `${r.created} new follow-up(s) found.` : 'Nothing new to follow up.'); await load(); } catch (e) { setError(e); } finally { setBusy(null); }
  };

  const totals = stats && Object.values(stats.byKind).reduce((t, k) => ({ contacted: t.contacted + k.contacted, booked: t.booked + k.booked }), { contacted: 0, booked: 0 });

  return (
    <div className="space-y-4">
      <SectionTabs label="Follow-up sections" value={section} onChange={(k) => { setSection(k); setPage(1); }}
        items={[['todo', 'To do', pendingCount], ['done', 'Done'], ['messages', 'WhatsApp messages']]} />

      {section !== 'messages' && <Panel title={section === 'todo' ? 'To do' : 'Done'} actions={<>
        {section === 'done' && <Pills label="Show" value={history} onChange={(k) => { setHistory(k); setPage(1); }}
          items={[['sent', 'Messaged'], ['called', 'Called'], ['booked', 'Came back'], ['dismissed', 'Dismissed'], ['all', 'All']]} />}
        {canSend && section === 'todo' && <Button variant="secondary" busy={busy === 'run'} onClick={run}>Check now</Button>}
      </>}>
        <div className="space-y-4">
          <ErrorBox error={error} />
          {notice && <Notice>{notice}</Notice>}
          {section === 'todo' && (
            <p className="text-sm text-white/60">
              Checked every morning: clients not seen in a while, PMU refreshes due, missed or cancelled appointments not rebooked, and touch-ups not booked.
              Clients who haven't agreed to WhatsApp offers are listed as calls.
              {totals && totals.contacted > 0 && <> Last 90 days: {totals.contacted} contacted, {totals.booked} came back ({Math.round((100 * totals.booked) / totals.contacted)}%).</>}
            </p>
          )}
          {rows && rows.length === 0 && <p className="text-sm text-white/60 py-6 text-center">{status === 'pending' ? 'Nothing to follow up right now.' : 'None.'}</p>}
          <ul className="divide-y divide-white/10">
            {(rows || []).map((f) => (
              <li key={f.id} className="py-4 grid gap-3 md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_14rem] md:items-start">
                <div className="min-w-0">
                  <div className="font-semibold truncate">{f.customer.name}</div>
                  <a className="text-sm text-white/70 underline" href={telHref(f.customer.phone)}>{formatPhone(f.customer.phone)}</a>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <Badge tone={f.channel === 'call' ? 'neutral' : 'info'}>{f.channel === 'call' ? 'Call' : 'WhatsApp'}</Badge>
                    {status !== 'pending' && <Badge tone={STATUS_TONE[f.status]}>{f.status}</Badge>}
                  </div>
                </div>
                <div className="min-w-0 text-sm space-y-1">
                  <div><span className="font-medium">{KIND[f.kind] || f.kind}.</span> <span className="text-white/70">{f.reason}</span></div>
                  <div className="rounded-lg bg-white/5 border border-white/10 p-2 text-white/85">
                    <span className="text-white/50 text-xs block">{f.channel === 'call' ? 'You could say' : 'Message'}</span>
                    {f.suggestion}
                  </div>
                  {f.note && <div className="text-white/60">Note: {f.note}</div>}
                </div>
                {f.status === 'pending' && (
                  <div className="flex items-center gap-2 md:justify-end">
                    {f.channel === 'whatsapp' && canSend && (
                      <Button size="sm" busy={busy === f.id} onClick={() => act(f.id, 'send', {}, `Message to ${f.customer.name} queued.`)}>Send message</Button>
                    )}
                    {f.channel === 'call' && (
                      <Button size="sm" variant="success" disabled={busy === f.id} onClick={() => act(f.id, 'called', { outcome: 'booked' }, 'Saved: booked.')}>Booked</Button>
                    )}
                    <MoreMenu label={f.channel === 'call' ? 'Call result' : 'More'} items={[
                      ...(f.channel === 'call' ? OUTCOMES.filter(([k]) => k !== 'booked').map(([key, label]) => ({ label, onClick: () => act(f.id, 'called', { outcome: key }, `Saved: ${label.toLowerCase()}.`) })) : []),
                      { label: 'Dismiss', onClick: () => act(f.id, 'dismiss', {}, 'Dismissed.') },
                    ]} />
                  </div>
                )}
              </li>
            ))}
          </ul>
          {total > PER_PAGE && (
            <div className="flex items-center gap-2 text-sm text-white/70">
              <span>{total} {status === 'pending' ? 'to do' : 'follow-ups'}</span>
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">‹</Button>
              <span>Page {page} of {Math.ceil(total / PER_PAGE)}</span>
              <Button size="sm" variant="secondary" disabled={page >= Math.ceil(total / PER_PAGE)} onClick={() => setPage(page + 1)} aria-label="Next page">›</Button>
            </div>
          )}
        </div>
      </Panel>}
      {section === 'messages' && <MessageLog />}
    </div>
  );
}
