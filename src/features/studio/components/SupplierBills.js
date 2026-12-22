import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { API_BASE_URL } from '../../../shared/api/endpoints';
import { getAuthToken } from '../../../shared/utils/auth';
import { api, day, openSignedLink, rupees } from '../api';
import { Badge, Button, DataTable, Drawer, ErrorBox, Input, Label, Notice, Panel, Select } from './ui';
import PhotoPicker from './PhotoPicker';
import { DatePicker } from './DatePicker';

const PAID_BY = [['bank', 'Bank transfer'], ['upi', 'UPI'], ['cash', 'Cash'], ['card', 'Card'], ['credit', 'Not paid yet']];
const PAID_LABEL = Object.fromEntries(PAID_BY);
const STATUS = { review: ['Checking', 'warn'], added: ['Added to stock', 'ok'], discarded: ['Discarded', 'neutral'] };
const DOC = { invoice: 'Invoice', quotation: 'Quotation', delivery_note: 'Delivery note', other: 'Bill' };
const PER_PAGE = 25;
const roundUp = (cost, times, step) => Math.max(step || 1, Math.ceil((cost * times) / (step || 1) - 1e-9) * (step || 1));
const n = (v) => Number(v).toLocaleString('en-IN', { maximumFractionDigits: 3 });

/**
 * Supplier bills on Stock (owner and manager): upload a bill, Claude reads every line, you check and set client
 * prices, then it's added to stock in one go. Prices on the bill are what the studio pays.
 */
export default function SupplierBills({ onAdded } = {}) {
  const [list, setList] = useState({ total: 0, rows: [] });
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null); // bill being checked
  const [files, setFiles] = useState([]);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const load = useCallback(() => api.get(`/inventory/bills?page=${page}`).then(setList).catch(setError), [page]);
  useEffect(() => { load(); }, [load]);

  const scan = async (e) => {
    e.preventDefault();
    if (!files.length) return;
    setError(null); setNotice(null); setScanning(true);
    const form = new FormData();
    files.forEach((f) => form.append('file', f));
    try {
      const res = await fetch(`${API_BASE_URL}/inventory/bills/scan`, { method: 'POST', headers: { Authorization: `Bearer ${getAuthToken()}` }, body: form });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error([].concat(body.message || `Couldn't read the bill (${res.status})`).join('\n'));
      setOpen(body);
      setFiles([]);
      e.target.reset?.();
      load();
    } catch (err) { setError(err); } finally { setScanning(false); }
  };

  const openBill = async (id) => { setError(null); try { setOpen(await api.get(`/inventory/bills/${id}`)); } catch (e) { setError(e); } };

  if (open) {
    return (
      <BillReview
        bill={open}
        onClose={() => { setOpen(null); load(); }}
        onDone={(msg) => { setOpen(null); setNotice(msg); load(); onAdded?.(); }}
      />
    );
  }

  const pages = Math.max(1, Math.ceil(list.total / 10));
  return (
    <Panel title="Supplier bills">
      <div className="space-y-4">
        <ErrorBox error={error} />
        {notice && <Notice>{notice}</Notice>}
        {list.notInExpenses > 0 && (
          <div role="status" className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm">
            {list.notInExpenses === 1 ? '1 bill added to stock isn\'t' : `${list.notInExpenses} bills added to stock aren't`} in Expenses yet. Press <strong>Record</strong> next to it to add what was paid.
          </div>
        )}
        <form onSubmit={scan} className="rounded-xl border border-dashed border-white/20 p-4 space-y-3">
          <p className="text-sm text-white/70">
            Upload a supplier's bill (PDF, or photos of each page). It's read line by line; you check it and set client prices before anything is added to stock.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp" aria-label="Bill file"
              onChange={(e) => setFiles([...e.target.files])}
              className="text-sm file:mr-3 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-white/10 file:text-white hover:file:bg-white/20"
            />
            <Button type="submit" busy={scanning} disabled={!files.length || scanning}>{scanning ? 'Reading the bill…' : 'Scan bill'}</Button>
          </div>
          {scanning && <p className="text-sm text-white/60">A long bill takes a minute or two. Keep this page open.</p>}
        </form>

        <DataTable
          rows={list.rows}
          onRowClick={(r) => openBill(r.id)}
          empty="No bills uploaded yet."
          columns={[
            { key: 'createdAt', label: 'Uploaded', render: (r) => day(r.createdAt) },
            { key: 'supplier', label: 'Supplier', render: (r) => r.supplierName },
            { key: 'billNo', label: 'Bill', render: (r) => [r.billNo, r.billDate && day(r.billDate)].filter(Boolean).join(' · ') },
            { key: 'total', label: 'Bill total', right: true, render: (r) => (r.billTotal ? rupees(r.billTotal) : '') },
            {
              key: 'expense', label: 'Expenses', render: (r) => r.status !== 'added' ? null : r.expenseId
                ? <Badge tone="ok">Recorded</Badge>
                : (
                  <span className="inline-flex items-center gap-2">
                    <Badge tone="warn">Not recorded</Badge>
                    <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); openBill(r.id); }}>Record</Button>
                  </span>
                ),
            },
            { key: 'status', label: 'Status', render: (r) => <><Badge tone={STATUS[r.status][1]}>{STATUS[r.status][0]}</Badge>{r.result && <span className="ml-2 text-xs text-white/60">{n(r.result.units)} pcs{r.result.newItems ? `, ${r.result.newItems} new items` : ''}</span>}</> },
          ]}
        />
        {pages > 1 && (
          <div className="flex items-center gap-2 text-sm text-white/70">
            <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">‹</Button>
            <span>Page {page} of {pages}</span>
            <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page">›</Button>
          </div>
        )}
      </div>
    </Panel>
  );
}

function BillReview({ bill, onClose, onDone }) {
  const editable = bill.status === 'review';
  const [head, setHead] = useState({ supplierName: bill.supplierName, billNo: bill.billNo || '', billDate: bill.billDate || '' });
  const [rule, setRule] = useState({ times: bill.settings.priceMultiplier, step: bill.settings.roundTo });
  const [tax, setTax] = useState({ taxRateId: bill.settings.newItemTaxRateId || '', hsn: bill.settings.newItemHsn || '7117' });
  const [rows, setRows] = useState(() => bill.lines.map((l) => ({
    ...l, include: true, quantity: l.quantity, unitCost: l.unitCost,
    name: l.suggested?.name || '', clientPrice: l.suggested?.clientPrice ?? '',
  })));
  const [show, setShow] = useState('all');
  const [page, setPage] = useState(1);
  const [allowDuplicate, setAllowDuplicate] = useState(false);
  // Discount on the whole bill; a discount printed on the bill is filled in.
  const [discount, setDiscount] = useState(bill.discount ? { type: 'amount', value: bill.discount } : { type: 'percent', value: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [toExpenses, setToExpenses] = useState({ record: true, paymentMethod: 'bank' });
  const [expense, setExpense] = useState(bill.expense);
  const [recording, setRecording] = useState(false);
  const recordExpense = async () => {
    setRecording(true); setError(null);
    try { setExpense((await api.post(`/inventory/bills/${bill.id}/expense`, { record: true, paymentMethod: toExpenses.paymentMethod })).expense); }
    catch (e) { setError(e); } finally { setRecording(false); }
  };
  const [stockItems, setStockItems] = useState(null); // for linking lines to items already in stock
  const [picking, setPicking] = useState(null); // line index being linked
  useEffect(() => { if (editable) api.get('/inventory/products').then(setStockItems).catch(() => setStockItems([])); }, [editable]);
  const linkTo = (index, p) => {
    set(index, { match: { productId: p.id, name: p.name, sku: p.sku, inStock: Number(p.onHand), clientPrice: p.soldAs ? Number(p.soldAs.price) : null, lastCost: p.unitCost != null ? Number(p.unitCost) : null, picked: true } });
    setPicking(null);
  };

  const issueLines = useMemo(() => new Set(bill.issues.map((i) => i.lineNo).filter((x) => x != null)), [bill.issues]);
  const filters = {
    all: ['All', () => true],
    new: ['New items', (r) => !r.match],
    stock: ['Already in stock', (r) => r.match],
    look: ['Needs a look', (r) => issueLines.has(r.lineNo) || r.unclear],
  };
  const shown = rows.filter(filters[show][1]);
  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const current = Math.min(page, pages);
  const set = (index, patch) => setRows((rs) => rs.map((r) => (r.index === index ? { ...r, ...patch } : r)));

  const gross = rows.reduce((s, r) => s + Number(r.quantity || 0) * Number(r.unitCost || 0), 0); // whole bill
  const dValue = Number(discount.value) || 0;
  const rate = !dValue || !gross ? 0 : discount.type === 'percent' ? dValue / 100 : dValue / gross;
  const discountProblem = rate >= 1 ? (discount.type === 'percent' ? 'Must be less than 100%.' : 'Must be less than the bill amount.') : null;
  const net = (cost) => Math.round(Number(cost || 0) * (1 - rate) * 100) / 100;
  const chosen = rows.filter((r) => r.include);
  const totals = {
    lines: chosen.length,
    units: chosen.reduce((s, r) => s + Number(r.quantity || 0), 0),
    cost: chosen.reduce((s, r) => s + Number(r.quantity || 0) * Number(r.unitCost || 0), 0),
    newItems: new Set(chosen.filter((r) => !r.match).map((r) => r.suggested.sku)).size,
  };
  totals.net = chosen.reduce((s, r) => s + Number(r.quantity || 0) * net(r.unitCost), 0);
  const applyRule = () => setRows((rs) => rs.map((r) => (r.match ? r : { ...r, clientPrice: roundUp(Number(r.unitCost), Number(rule.times), Number(rule.step)) })));

  // Problems to fix before adding, shown in plain words (the server checks these too).
  const blockers = [];
  if (totals.newItems > 0 && !tax.taxRateId) blockers.push('Choose the GST rate for new items (next to HSN).');
  if (totals.newItems > 0 && !/^\d{4,8}$/.test(tax.hsn)) blockers.push('HSN code for new items: 4 to 8 digits.');
  const noPrice = chosen.filter((r) => !r.match && !(Number(r.clientPrice) > 0));
  if (noPrice.length) blockers.push(`Client price missing on line${noPrice.length > 1 ? 's' : ''} ${noPrice.slice(0, 8).map((r) => r.lineNo ?? r.index + 1).join(', ')}${noPrice.length > 8 ? '…' : ''}.`);
  const noName = chosen.filter((r) => !r.match && !r.name?.trim());
  if (noName.length) blockers.push(`Item name missing on line${noName.length > 1 ? 's' : ''} ${noName.slice(0, 8).map((r) => r.lineNo ?? r.index + 1).join(', ')}.`);
  if (chosen.some((r) => !(Number(r.quantity) > 0))) blockers.push('Every ticked line needs a quantity above 0.');
  if (discountProblem) blockers.push(`Discount: ${discountProblem}`);

  const add = async () => {
    setBusy(true); setError(null);
    try {
      const res = await api.post(`/inventory/bills/${bill.id}/add`, {
        supplierName: head.supplierName.trim(), billNo: head.billNo.trim() || null, billDate: head.billDate || null, allowDuplicate,
        discount: dValue > 0 ? { type: discount.type, value: dValue } : null,
        expense: toExpenses,
        taxRateId: tax.taxRateId ? Number(tax.taxRateId) : undefined, hsn: tax.hsn,
        lines: rows.map((r) => ({
          index: r.index, include: r.include, quantity: Number(r.quantity), unitCost: Number(r.unitCost),
          productId: r.match?.productId ?? null, name: r.match ? undefined : r.name, clientPrice: r.match ? undefined : Number(r.clientPrice),
        })),
      });
      // Remember the price rule and GST for next time (after adding, so it can never block the bill).
      api.put('/inventory/bill-settings', { priceMultiplier: Number(rule.times) || 1, roundTo: Math.max(0, Math.round(Number(rule.step) || 0)), ...(tax.taxRateId ? { newItemTaxRateId: Number(tax.taxRateId) } : {}), ...(/^\d{4,8}$/.test(tax.hsn) ? { newItemHsn: tax.hsn } : {}) }).catch(() => {});
      onDone(`Added to stock: ${n(res.units)} pieces over ${res.lines} lines (${rupees(res.cost)} at cost${res.discount ? `, after ${rupees(res.discount)} discount` : ''})${toExpenses.record ? `, and ${rupees(res.cost + (res.tax || 0))} recorded in Expenses` : ''}${res.newItems ? `, ${res.newItems} new items now on sale in Billing` : ''}.`);
    } catch (e) { setError(e); setConfirming(false); } finally { setBusy(false); }
  };

  const discard = async () => {
    if (!window.confirm('Discard this scan? Nothing has been added to stock.')) return;
    try { await api.post(`/inventory/bills/${bill.id}/discard`); onClose(); } catch (e) { setError(e); }
  };

  const issuesGeneral = bill.issues.filter((i) => i.lineNo == null);
  return (
    <Panel
      title={editable ? 'Check the bill before adding to stock' : `Bill ${bill.billNo || ''} · ${bill.supplierName}`}
      actions={<div className="flex gap-2">
        {bill.files.length > 0 && <Button variant="secondary" onClick={() => openSignedLink(`/inventory/bills/${bill.id}/files/0`)}>Open bill</Button>}
        <Button variant="secondary" onClick={onClose}>Back</Button>
      </div>}
    >
      <div className="space-y-4">
        <ErrorBox error={error} />
        {!editable && bill.status === 'added' && (
          expense ? (
            <p className="text-sm text-white/70">In Expenses: <strong>{rupees(expense.amount)}</strong> on {day(expense.date)} · {PAID_LABEL[expense.paymentMethod] || expense.paymentMethod}</p>
          ) : (
            <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 flex flex-wrap items-end gap-3">
              <p className="text-sm flex-1 min-w-[16rem]">This bill isn't in Expenses yet. Record {rupees((bill.result?.cost || 0) + (bill.result?.tax || 0))} (what was paid, after any discount)?</p>
              <Label label="Paid by">
                <Select className="!w-40" value={toExpenses.paymentMethod} onChange={(e) => setToExpenses({ ...toExpenses, paymentMethod: e.target.value })}>
                  {PAID_BY.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </Select>
              </Label>
              <Button busy={recording} onClick={recordExpense}>Record in Expenses</Button>
            </div>
          )
        )}
        {!editable && bill.result && (
          <Notice>Added {day(bill.addedAt)}: {n(bill.result.units)} pieces over {bill.result.lines} lines, {rupees(bill.result.cost)} at cost{bill.result.discount ? ` (after ${rupees(bill.result.discount)} discount)` : ''}{bill.result.newItems ? `, ${bill.result.newItems} new items` : ''}.</Notice>
        )}

        <div className="flex flex-wrap gap-3 items-end">
          <Label label="Supplier" className="min-w-[14rem]">
            <Input value={head.supplierName} disabled={!editable} onChange={(e) => setHead({ ...head, supplierName: e.target.value })} />
          </Label>
          {editable && bill.newSupplier && <Badge tone="info">New supplier</Badge>}
          <Label label="Bill no."><Input className="!w-32" value={head.billNo} disabled={!editable} onChange={(e) => setHead({ ...head, billNo: e.target.value })} /></Label>
          <Label label="Bill date"><DatePicker className="!w-44" value={head.billDate} disabled={!editable} onChange={(v) => setHead({ ...head, billDate: v })} /></Label>
          <div className="text-sm text-white/70 pb-2">
            {DOC[bill.documentType] || 'Bill'}{bill.billTotal != null && <> · total {rupees(bill.billTotal)}</>}{bill.taxTotal ? <> (GST {rupees(bill.taxTotal)})</> : null}
          </div>
        </div>

        {editable && bill.duplicateOf && (
          <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm space-y-2">
            <p>Bill {bill.billNo} from {bill.supplierName} was already added to stock on {day(bill.duplicateOf.addedAt)}.</p>
            <label className="flex items-center gap-2"><input type="checkbox" checked={allowDuplicate} onChange={(e) => setAllowDuplicate(e.target.checked)} /> This is a different delivery; add it anyway</label>
          </div>
        )}
        {editable && (issuesGeneral.length > 0 || bill.notes) && (
          <div className="rounded-xl border border-white/15 bg-white/5 p-3 text-sm space-y-1">
            {issuesGeneral.map((i) => <p key={i.message}>⚠ {i.message}</p>)}
            {bill.notes && <p className="text-white/60">Note from the scan: {bill.notes}</p>}
          </div>
        )}

        {editable && (
          <div className="rounded-xl border border-white/10 p-3 flex flex-wrap gap-3 items-end">
            <Label label="Discount on the whole bill" hint={discountProblem || (rate > 0 ? `${(rate * 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}% off every piece: stock is valued at what you really paid. Client prices are still worked out from the bill price.` : (bill.discount ? 'Read from the bill.' : 'Leave empty if there is none.'))}>
              <div className="flex gap-2">
                <Select className="!w-20" aria-label="Discount type" value={discount.type} onChange={(e) => setDiscount({ ...discount, type: e.target.value })}>
                  <option value="percent">%</option>
                  <option value="amount">₹</option>
                </Select>
                <Input type="number" min="0" step="0.01" className="!w-32" aria-label="Discount" value={discount.value} onChange={(e) => setDiscount({ ...discount, value: e.target.value })} placeholder="0" />
              </div>
            </Label>
            {rate > 0 && !discountProblem && <p className="text-sm text-white/70 pb-2">{rupees(gross)} − {rupees(gross * rate)} = <strong>{rupees(gross * (1 - rate))}</strong> for the whole bill</p>}
          </div>
        )}

        {editable && totals.newItems > 0 && (
          <div className="rounded-xl border border-white/10 p-3 flex flex-wrap gap-3 items-end">
            <Label label="Client price = cost ×"><Input type="number" min="1" step="0.1" className="!w-24" value={rule.times} onChange={(e) => setRule({ ...rule, times: e.target.value })} /></Label>
            <Label label="Round up to ₹ (0 = off)"><Input type="number" min="0" className="!w-24" value={rule.step} onChange={(e) => setRule({ ...rule, step: e.target.value })} /></Label>
            <Button variant="secondary" onClick={applyRule}>Apply to new items</Button>
            <span className="flex-1" />
            <Label label="GST for new items">
              <Select className="!w-40" value={tax.taxRateId} onChange={(e) => setTax({ ...tax, taxRateId: e.target.value })}>
                <option value="">Choose…</option>
                {bill.taxRates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
            </Label>
            <Label label="HSN"><Input className="!w-28" value={tax.hsn} onChange={(e) => setTax({ ...tax, hsn: e.target.value.replace(/\D/g, '').slice(0, 8) })} /></Label>
          </div>
        )}

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Show">
          {Object.entries(filters).map(([k, [label, fn]]) => (
            <button key={k} type="button" aria-pressed={show === k} onClick={() => { setShow(k); setPage(1); }}
              className={`px-3 py-1.5 rounded-lg text-sm border ${show === k ? 'bg-white text-black border-white' : 'bg-white/5 border-white/15 hover:bg-white/15'}`}>
              {label} ({rows.filter(fn).length})
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-white/60 text-left">
              <tr>
                {editable && <th className="p-2 w-8"><span className="sr-only">Add</span></th>}
                <th className="p-2">#</th>
                <th className="p-2"><span className="sr-only">Photo</span></th>
                <th className="p-2 min-w-[18rem]">Item</th>
                <th className="p-2 text-right">Qty</th>
                <th className="p-2 text-right">Cost each</th>
                <th className="p-2 text-right">Client price</th>
                <th className="p-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {shown.slice((current - 1) * PER_PAGE, current * PER_PAGE).map((r) => {
                const flagged = issueLines.has(r.lineNo) || r.unclear;
                const lineIssues = bill.issues.filter((i) => i.lineNo != null && i.lineNo === r.lineNo);
                return (
                  <tr key={r.index} className={`border-t border-white/10 align-top ${r.include ? '' : 'opacity-50'}`}>
                    {editable && <td className="p-2"><input type="checkbox" aria-label={`Add line ${r.lineNo ?? r.index + 1}`} checked={r.include} onChange={(e) => set(r.index, { include: e.target.checked })} /></td>}
                    <td className="p-2 text-white/60">{r.lineNo ?? r.index + 1}</td>
                    <td className="p-2">
                      <PhotoPicker
                        imageUrl={r.imageUrl} alt={r.description} disabled={!editable}
                        uploadPath={`/inventory/bills/${bill.id}/lines/${r.index}/photo`}
                        onUploaded={(url) => set(r.index, { imageUrl: url })}
                      />
                    </td>
                    <td className="p-2 space-y-1">
                      {picking === r.index ? (
                        <ItemPicker line={r} items={stockItems} onPick={(p) => linkTo(r.index, p)} onCancel={() => setPicking(null)} />
                      ) : r.match ? (
                        <>
                          <div>{r.match.name}</div>
                          <div className="text-xs text-white/60 flex flex-wrap items-center gap-x-2 gap-y-1">
                            <Badge tone="ok">In stock: {n(r.match.inStock)}</Badge>
                            {(r.match.picked || r.match.linked) && <span>{r.match.picked ? 'Linked by you; remembered for this supplier' : 'Linked earlier'}</span>}
                            {r.match.lastCost != null && Number(r.match.lastCost) !== Number(r.unitCost) && <span>last cost {rupees(r.match.lastCost)}</span>}
                            {editable && <button type="button" className="underline hover:text-white" onClick={() => setPicking(r.index)}>Change</button>}
                            {editable && r.suggested && <button type="button" className="underline hover:text-white" onClick={() => set(r.index, { match: null })}>Create a new item instead</button>}
                            {editable && !r.suggested && r.match.picked && <button type="button" className="underline hover:text-white" onClick={() => set(r.index, { match: bill.lines.find((l) => l.index === r.index).match })}>Undo</button>}
                          </div>
                        </>
                      ) : editable ? (
                        <>
                          <Input value={r.name} aria-label="Item name" onChange={(e) => set(r.index, { name: e.target.value })} />
                          <div className="text-xs text-white/50 flex flex-wrap items-center gap-2">
                            <Badge tone="info">New item</Badge> <span className="font-mono">{r.suggested.sku}</span>
                            <button type="button" className="underline text-white/70 hover:text-white" onClick={() => setPicking(r.index)}>Same as an item you already stock?</button>
                          </div>
                        </>
                      ) : <div>{r.name}</div>}
                      <div className="text-xs text-white/50">Bill: {[r.styleNo && `style ${r.styleNo}`, r.description, r.colour, r.size, r.metal].filter(Boolean).join(' · ')}</div>
                      {flagged && (
                        <div className="text-xs text-amber-300">⚠ {[...lineIssues.map((i) => i.message), ...(r.unclear && !lineIssues.length ? [r.unclear] : [])].join(' ')}</div>
                      )}
                    </td>
                    <td className="p-2 text-right">
                      {editable ? <Input type="number" min="0" step="1" aria-label="Quantity" className="!w-20 text-right" value={r.quantity} onChange={(e) => set(r.index, { quantity: e.target.value })} /> : n(r.quantity)}
                    </td>
                    <td className="p-2 text-right">
                      {editable ? <Input type="number" min="0" step="0.01" aria-label="Cost each" className="!w-24 text-right" value={r.unitCost} onChange={(e) => set(r.index, { unitCost: e.target.value })} /> : rupees(r.unitCost)}
                      {editable && rate > 0 && !discountProblem && <div className="text-xs text-emerald-300 mt-1 whitespace-nowrap">{rupees(net(r.unitCost))} after discount</div>}
                    </td>
                    <td className="p-2 text-right">
                      {r.match
                        ? <span className="text-white/70">{r.match.clientPrice != null ? rupees(r.match.clientPrice) : '–'}</span>
                        : editable ? <Input type="number" min="0" step="1" aria-label="Client price" className="!w-24 text-right" value={r.clientPrice} onChange={(e) => set(r.index, { clientPrice: e.target.value })} /> : ''}
                    </td>
                    <td className="p-2 text-right whitespace-nowrap">{rupees(Number(r.quantity || 0) * Number(r.unitCost || 0))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!shown.length && <p className="text-sm text-white/60 p-2">Nothing here.</p>}
        </div>
        {pages > 1 && (
          <div className="flex items-center gap-2 text-sm text-white/70">
            <Button variant="secondary" disabled={current <= 1} onClick={() => setPage(current - 1)} aria-label="Previous page">‹</Button>
            <span>Page {current} of {pages}</span>
            <Button variant="secondary" disabled={current >= pages} onClick={() => setPage(current + 1)} aria-label="Next page">›</Button>
          </div>
        )}

        {editable && (
          <div className="border-t border-white/10 pt-4 space-y-3">
            <p className="text-sm">
              Adding <strong>{totals.lines}</strong> of {rows.length} lines: <strong>{n(totals.units)}</strong> pieces, <strong>{rupees(rate > 0 && !discountProblem ? totals.net : totals.cost)}</strong> at cost
              {rate > 0 && !discountProblem && <> ({rupees(totals.cost)} at bill price, less {rupees(totals.cost - totals.net)} discount)</>}
              {totals.newItems > 0 && <>; <strong>{totals.newItems}</strong> new items will be created and sold in Billing at the client price</>}.
            </p>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={toExpenses.record} onChange={(e) => setToExpenses({ ...toExpenses, record: e.target.checked })} />
                Also record in Expenses ({rupees((rate > 0 && !discountProblem ? totals.net : totals.cost) + (bill.taxTotal && gross ? bill.taxTotal * totals.cost / gross : 0))}{bill.taxTotal ? ' incl. GST' : ''})
              </label>
              {toExpenses.record && (
                <Select className="!w-40" aria-label="Paid by" value={toExpenses.paymentMethod} onChange={(e) => setToExpenses({ ...toExpenses, paymentMethod: e.target.value })}>
                  {PAID_BY.map(([v, t]) => <option key={v} value={v}>Paid by: {t}</option>)}
                </Select>
              )}
            </div>
            {blockers.length > 0 && (
              <ul className="text-sm text-amber-200 list-disc pl-5 space-y-0.5">{blockers.map((b) => <li key={b}>{b}</li>)}</ul>
            )}
            {confirming ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm">Add this to stock now?</span>
                <Button variant="success" busy={busy} onClick={add}>Yes, add to stock</Button>
                <Button variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>Not yet</Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button variant="success" disabled={!totals.lines || blockers.length > 0 || (bill.duplicateOf && !allowDuplicate)} onClick={() => setConfirming(true)}>Add to stock…</Button>
                <Button variant="secondary" onClick={discard}>Discard scan</Button>
              </div>
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}

/** Words that describe an item, for finding likely matches ("helix", "gold", "1.2x8mm", "titanium"…). */
const words = (s) => String(s || '').toLowerCase().replace(/surgical steel|\bss\b/g, 'steel').replace(/\bt\b|\bti\b/g, 'titanium').split(/[^a-z0-9.]+/).filter((w) => w.length > 1);

/** Search the studio's stock to link a bill line to an item it already has (under another name). */
function ItemPicker({ line, items, onPick, onCancel }) {
  const [q, setQ] = useState('');
  const lineWords = useMemo(() => new Set(words([line.description, line.colour, line.size, line.metal, line.styleNo].join(' '))), [line]);
  const results = useMemo(() => {
    if (!items) return [];
    const typed = words(q);
    return items
      .map((p) => {
        const hay = words(`${p.name} ${p.sku}`);
        if (typed.length && !typed.every((t) => hay.some((h) => h.includes(t)))) return null;
        return { p, score: hay.filter((h) => lineWords.has(h)).length };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score || a.p.name.localeCompare(b.p.name))
      .slice(0, 8)
      .map((x) => x.p);
  }, [items, q, lineWords]);

  return (
    <div className="rounded-lg border border-white/20 bg-black/40 p-2 space-y-2">
      <div className="flex gap-2">
        <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your stock (name or code)" aria-label="Search your stock" />
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
      {!items ? <p className="text-xs text-white/60">Loading…</p> : results.length === 0 ? <p className="text-xs text-white/60">No items match.</p> : (
        <ul className="max-h-72 overflow-y-auto divide-y divide-white/10">
          {results.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onPick(p)} className="w-full flex items-center gap-3 p-2 text-left hover:bg-white/10 rounded-md">
                {p.imageUrl ? <img src={p.imageUrl} alt="" className="w-9 h-9 object-contain rounded bg-white shrink-0" /> : <div className="w-9 h-9 rounded bg-white/5 shrink-0" />}
                <span className="flex-1 min-w-0">
                  <span className="block truncate">{p.name}</span>
                  <span className="block text-xs text-white/50 font-mono truncate">{p.sku}</span>
                </span>
                <span className="text-xs text-white/60 whitespace-nowrap">{n(p.onHand)} in stock{p.soldAs ? ` · ${rupees(p.soldAs.price)}` : ''}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** Your suppliers: contact details, GSTIN and how long deliveries take (used for bills and purchase orders). */
export function Suppliers() {
  const [rows, setRows] = useState([]);
  const [editing, setEditing] = useState(null); // supplier id, or 'new'
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const load = useCallback(() => api.get('/inventory/suppliers').then(setRows).catch(setError), []);
  useEffect(() => { load(); }, [load]);
  const done = (msg) => { setEditing(null); setNotice(msg); setError(null); load(); };
  return (
    <Panel title="Suppliers" actions={editing !== 'new' && <Button onClick={() => { setEditing('new'); setNotice(null); }}>+ New supplier</Button>}>
      <div className="space-y-3">
        <ErrorBox error={error} />
        {notice && <Notice>{notice}</Notice>}

        <DataTable
          rows={rows}
          onRowClick={(r) => setEditing(r.id)}
          empty="No suppliers yet. They're added when you upload a bill, or here."
          columns={[
            { key: 'name', label: 'Supplier', render: (r) => <>{r.name}{!r.active && <span className="ml-2"><Badge>Not used</Badge></span>}</> },
            { key: 'phone', label: 'Phone', render: (r) => r.phone || '' },
            { key: 'email', label: 'Email', render: (r) => r.email || '' },
            { key: 'gstin', label: 'GSTIN', render: (r) => <span className="font-mono text-xs">{r.gstin || ''}</span> },
            { key: 'lead', label: 'Delivery', right: true, render: (r) => `${r.leadTimeDays} days` },
          ]}
        />
        {editing && (
          <Drawer title={editing === 'new' ? 'New supplier' : rows.find((r) => r.id === editing)?.name || 'Supplier'} onClose={() => setEditing(null)} width="max-w-xl">
            <div className="mb-3"><ErrorBox error={error} /></div>
            <SupplierForm key={editing} supplier={editing === 'new' ? undefined : rows.find((r) => r.id === editing)} onDone={done} onCancel={() => setEditing(null)} onError={setError} />
          </Drawer>
        )}
      </div>
    </Panel>
  );
}

function SupplierForm({ supplier, onDone, onCancel, onError }) {
  const [f, setF] = useState({
    name: supplier?.name || '', phone: supplier?.phone || '', email: supplier?.email || '', gstin: supplier?.gstin || '',
    leadTimeDays: supplier?.leadTimeDays ?? 7, notes: supplier?.notes || '',
  });
  const problem = f.name.trim().length < 2 ? 'Enter the supplier name.' : f.gstin && !GSTIN.test(f.gstin) ? 'GSTIN should look like 29ABCDE1234F1Z5.' : null;
  const save = async (e) => {
    e.preventDefault();
    const body = {
      name: f.name.trim(), leadTimeDays: Math.min(90, Math.max(1, Number(f.leadTimeDays) || 7)),
      ...(f.phone.trim() ? { phone: f.phone.trim() } : {}), ...(f.email.trim() ? { email: f.email.trim() } : {}),
      ...(f.gstin ? { gstin: f.gstin } : {}), ...(f.notes.trim() ? { notes: f.notes.trim() } : {}),
    };
    try {
      if (supplier) await api.patch(`/inventory/suppliers/${supplier.id}`, body);
      else await api.post('/inventory/suppliers', body);
      onDone(supplier ? `${body.name} saved.` : `${body.name} added.`);
    } catch (err) { onError(err); }
  };
  const toggle = async () => {
    try { await api.patch(`/inventory/suppliers/${supplier.id}`, { active: !supplier.active }); onDone(supplier.active ? `${supplier.name} marked as not used.` : `${supplier.name} is in use again.`); } catch (err) { onError(err); }
  };
  return (
    <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="space-y-3">
      {!supplier && <h3 className="font-semibold">New supplier</h3>}
      <div className="grid md:grid-cols-3 gap-3">
        <Label label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus={!supplier} /></Label>
        <Label label="Phone (optional)"><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Label>
        <Label label="Email (optional)"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Label>
        <Label label="GSTIN (optional)"><Input className="font-mono" value={f.gstin} onChange={(e) => setF({ ...f, gstin: e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 15) })} /></Label>
        <Label label="Delivery takes (days)" hint="Used to plan reorders"><Input type="number" min="1" max="90" value={f.leadTimeDays} onChange={(e) => setF({ ...f, leadTimeDays: e.target.value })} /></Label>
        <Label label="Notes (optional)"><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="e.g. Contact: Ravi; pays by UPI" /></Label>
      </div>
      {problem && f.name && <p className="text-sm text-amber-200">{problem}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={Boolean(problem)}>{supplier ? 'Save' : 'Add supplier'}</Button>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
        {supplier && <Button variant="secondary" onClick={toggle}>{supplier.active ? 'Mark as not used' : 'Use again'}</Button>}
      </div>
    </form>
  );
}
