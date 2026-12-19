import React, { useCallback, useEffect, useState } from 'react';
import { api, day, rupees, todayIndia } from '../api';
import { Button, DataTable, ErrorBox, Input, Label, Panel, Select } from './ui';

const CATEGORIES = [['rent', 'Rent'], ['supplies', 'Supplies'], ['utilities', 'Electricity, water, internet'], ['marketing', 'Marketing and ads'], ['software', 'Software and online services'], ['repairs', 'Repairs and maintenance'], ['professional_fees', 'Accountant and other fees'], ['wages', 'Wages: help not on payroll (cleaning, freelancers)'], ['other', 'Other']];
const LABEL = Object.fromEntries([...CATEGORIES, ['salary', 'Salary (from payroll)'], ['stock', 'Stock (supplier bills)']]);
const METHODS = [['upi', 'UPI'], ['bank', 'Bank transfer'], ['card', 'Card'], ['cash', 'Cash']];
const PER_PAGE = 5;
const blank = () => ({ date: todayIndia(), amount: '', purpose: '', category: 'supplies', paymentMethod: 'upi', vendor: '', gstPaid: '' });

/** Running costs (rent, supplies, bills). Salaries come from payroll. Feeds the dashboard's profit and the accountant's export. */
export default function Expenses({ isOwner }) {
  const [month, setMonth] = useState(todayIndia().slice(0, 7));
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(blank);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);

  const load = useCallback(() => {
    const [y, m] = month.split('-').map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    api.get(`/expenses?from=${month}-01&to=${month}-${String(last).padStart(2, '0')}`).then(setRows).catch(setError);
  }, [month]);
  useEffect(() => { load(); setPage(1); }, [load]);

  const add = async (e) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await api.post('/expenses', { ...form, amount: Number(form.amount), gstPaid: form.gstPaid ? Number(form.gstPaid) : undefined, vendor: form.vendor || undefined });
      setForm({ ...blank(), date: form.date, category: form.category, paymentMethod: form.paymentMethod });
      setPage(1); // newest first, so the new expense is on page 1
      load();
    } catch (err) { setError(err); } finally { setBusy(false); }
  };
  const remove = async (id) => { try { await api.del(`/expenses/${id}`); load(); } catch (err) { setError(err); } };
  // The real amount from an invoice, replacing the system's estimate (paid services).
  const [fix, setFix] = useState(null);
  const saveAmount = async () => {
    try {
      await api.patch(`/expenses/${fix.id}/amount`, { amount: Number(fix.amount), ...(fix.gst !== '' ? { gstPaid: Number(fix.gst) } : {}) });
      setFix(null); load();
    } catch (err) { setError(err); }
  };
  const total = rows.reduce((s, r) => s + Number(r.amount), 0);
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const current = Math.min(page, pages); // stays valid after deleting the last item on a page
  const shown = rows.slice((current - 1) * PER_PAGE, current * PER_PAGE);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <Panel title="Expenses" actions={<Input type="month" className="!w-auto" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month" />}>
      <div className="space-y-4">
        <ErrorBox error={error} />
        <form onSubmit={add} className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
          <Label label="Date"><Input type="date" max={todayIndia()} value={form.date} onChange={set('date')} required /></Label>
          <Label label="Amount (₹)"><Input type="number" min="1" step="0.01" value={form.amount} onChange={set('amount')} required /></Label>
          <Label label="Type" hint={form.category === 'wages' ? 'Not for anyone set up under Staff: their salary is added by payroll.' : undefined}><Select value={form.category} onChange={set('category')}>{CATEGORIES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select></Label>
          <Label label="Paid by"><Select value={form.paymentMethod} onChange={set('paymentMethod')}>{METHODS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select></Label>
          <Label label="What for" className="col-span-2"><Input value={form.purpose} onChange={set('purpose')} placeholder="e.g. Gloves and needles" required minLength={2} /></Label>
          <Label label="Paid to (optional)"><Input value={form.vendor} onChange={set('vendor')} /></Label>
          <Label label="GST on their bill (optional)"><Input type="number" min="0" step="0.01" value={form.gstPaid} onChange={set('gstPaid')} /></Label>
          <div className="col-span-2 md:col-span-4"><Button type="submit" busy={busy}>Add expense</Button></div>
        </form>
        <DataTable
          rows={shown}
          empty="No expenses this month."
          columns={[
            { key: 'date', label: 'Date', render: (r) => day(new Date(r.expenseDate).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })) },
            { key: 'purpose', label: 'What for', render: (r) => <div><div>{r.purpose}</div>{r.vendor && <div className="text-xs text-white/50">{r.vendor}</div>}</div> },
            { key: 'category', label: 'Type', render: (r) => LABEL[r.category] || r.category || 'Other' },
            { key: 'amount', label: 'Amount', right: true, render: (r) => (fix?.id === r.id ? (
              <div className="flex flex-col items-end gap-1">
                <Input className="!w-28 !py-1 text-right" type="number" min="0" step="0.01" value={fix.amount} onChange={(e) => setFix({ ...fix, amount: e.target.value })} aria-label="Invoice amount" autoFocus />
                <Input className="!w-28 !py-1 text-right" type="number" min="0" step="0.01" value={fix.gst} onChange={(e) => setFix({ ...fix, gst: e.target.value })} placeholder="GST (optional)" aria-label="GST on the invoice" />
                <span className="flex gap-1">
                  <Button className="!py-1 !px-2 text-xs" disabled={!(Number(fix.amount) >= 0) || fix.amount === ''} onClick={saveAmount}>Save</Button>
                  <Button variant="secondary" className="!py-1 !px-2 text-xs" onClick={() => setFix(null)}>Cancel</Button>
                </span>
              </div>
            ) : (
              <>
                <div>{rupees(r.amount)}</div>
                {r.paymentMethod === 'credit' && <div className="text-xs text-amber-300">Not paid yet</div>}
                {r.estimated && (
                  <div className="text-xs text-amber-300">
                    Estimate{isOwner && <> · <button type="button" className="underline" onClick={() => setFix({ id: r.id, amount: String(Number(r.amount)), gst: r.gstPaid != null ? String(Number(r.gstPaid)) : '' })}>enter invoice amount</button></>}
                  </div>
                )}
              </>
            )) },
            { key: 'x', label: '', right: true, render: (r) => isOwner && r.category !== 'salary' ? <Button variant="secondary" className="!py-1 !px-2 text-xs" onClick={() => remove(r.id)}>Delete</Button> : null },
          ]}
        />
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-white/70">
          <span>Total this month ({rows.length} expense{rows.length === 1 ? '' : 's'}): <strong className="text-white">{rupees(total)}</strong></span>
          {pages > 1 && (
            <span className="flex items-center gap-2">
              <Button variant="secondary" disabled={current <= 1} onClick={() => setPage(current - 1)} aria-label="Previous page">‹</Button>
              <span>Page {current} of {pages}</span>
              <Button variant="secondary" disabled={current >= pages} onClick={() => setPage(current + 1)} aria-label="Next page">›</Button>
            </span>
          )}
        </div>
      </div>
    </Panel>
  );
}
