import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, Button, DataTable, ErrorBox, Panel } from './ui';

const TONE = { scheduled: 'neutral', sending: 'info', sent: 'info', delivered: 'ok', read: 'ok', failed: 'danger', skipped: 'warn', cancelled: 'neutral' };
const STATUS = { scheduled: 'Waiting to send', sending: 'Sending', sent: 'Sent', delivered: 'Delivered', read: 'Read', failed: 'Failed', skipped: 'Skipped', cancelled: 'Cancelled' };
export const MESSAGE_LABEL = {
  invoice_receipt: 'Invoice', aftercare_tattoo: 'Tattoo aftercare', aftercare_piercing: 'Piercing aftercare', aftercare_pmu: 'PMU aftercare',
  healing_checkin: 'Healing check-in', review_request: 'Review request', pmu_touchup_reminder: 'Touch-up reminder',
  piercing_downsize_reminder: 'Downsize reminder', points_expiring: 'Points expiring',
  visit_thanks: 'Thank you, invoice and aftercare', booking_confirmation: 'Booking confirmation', consent_link: 'Consent form link', consent_in_studio: 'Consent form at the studio', appointment_reminder: 'Appointment reminder',
  appointment_reminder_soon: 'Reminder (2 hours before)', winback: 'Welcome back offer', pmu_refresh: 'PMU refresh offer',
  birthday_wish: 'Birthday wish', birthday_soon: 'Birthday (coming up)', text: 'Chat reply',
  chat_redirect: 'Automatic reply: chat on the usual number', promotion: 'Promotion', payslip: 'Payslip',
};
const FILTERS = [['all', 'All'], ['problems', 'Problems'], ['waiting', 'Waiting to send']];
const PER_PAGE = 10;

/** Every WhatsApp message to clients: automatic ones after bills and bookings, follow-ups, birthdays. */
export default function MessageLog() {
  const [data, setData] = useState({ total: 0, rows: [], testMode: false });
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  // One page at a time from the server, so every message is reachable however many there are.
  useEffect(() => {
    const status = filter === 'all' ? '' : `&status=${filter}`;
    api.get(`/messaging/log?page=${page}&pageSize=${PER_PAGE}${status}`).then(setData).catch(setError);
  }, [filter, page]);
  const pages = Math.max(1, Math.ceil(data.total / PER_PAGE));
  const current = page;
  const anyTest = data.testMode;

  return (
    <Panel title="WhatsApp messages to clients" actions={
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Show">
        {FILTERS.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => { setFilter(k); setPage(1); }}
            className={`px-3 py-1.5 rounded-lg text-sm border ${filter === k ? 'bg-white text-black border-white' : 'bg-white/5 border-white/15 hover:bg-white/15'}`}>{label}</button>
        ))}
      </div>
    }>
      <div className="space-y-3">
        <ErrorBox error={error} />
        <p className="text-sm text-white/60">
          Sent automatically after bills and bookings, plus follow-up offers and birthday wishes.
          {anyTest && ' "Test" means WhatsApp isn\'t connected yet, so nothing actually went out.'}
        </p>
        <DataTable
          rows={data.rows}
          empty={filter === 'problems' ? 'No failed or skipped messages.' : filter === 'waiting' ? 'Nothing waiting to send.' : 'No messages yet.'}
          columns={[
            { key: 'when', label: 'When', render: (r) => new Date(r.sentAt || r.scheduledFor).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) },
            { key: 'client', label: 'Client', render: (r) => r.customer?.name || '–' },
            { key: 'template', label: 'Message', render: (r) => MESSAGE_LABEL[r.template] || r.template.replace(/_/g, ' ') },
            { key: 'status', label: 'Status', render: (r) => <><Badge tone={TONE[r.status]}>{STATUS[r.status] || r.status}</Badge>{r.dryRun && <span className="ml-1"><Badge tone="warn">test</Badge></span>}</> },
            { key: 'error', label: '', render: (r) => <span className="text-xs text-white/60">{r.status === 'skipped' && /agreed/.test(r.error || '') ? 'No WhatsApp consent' : r.error}</span> },
          ]}
        />
        {pages > 1 && (
          <div className="flex items-center gap-2 text-sm text-white/70">
            <span>{data.total} messages</span>
            <Button variant="secondary" disabled={current <= 1} onClick={() => setPage(current - 1)} aria-label="Previous page">‹</Button>
            <span>Page {current} of {pages}</span>
            <Button variant="secondary" disabled={current >= pages} onClick={() => setPage(current + 1)} aria-label="Next page">›</Button>
          </div>
        )}
      </div>
    </Panel>
  );
}
