import React, { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL } from '../../../shared/api/endpoints';
import { getAuthToken } from '../../../shared/utils/auth';
import { api, day, openSignedLink, rupees, todayIndia } from '../api';
import ItemSearch from '../components/ItemSearch';
import { Badge, Button, DataTable, ErrorBox, Input, Label, Notice, Panel, Select } from '../components/ui';
import PhoneInput, { formatPhone, phoneLooksValid } from '../components/PhoneInput';
import Expenses from '../components/Expenses';

const METHODS = [['upi', 'UPI'], ['card', 'Card'], ['cash', 'Cash']];
const REPORTS = [
  ['sales-register', 'Sales register'],
  ['gstr1-b2cs', 'GSTR-1 B2C'],
  ['hsn-summary', 'HSN/SAC summary'],
  ['credit-notes', 'Credit notes'],
  ['payments-summary', 'Payments by method'],
  ['expense-register', 'Expense register'],
];

export default function BillingTab({ role }) {
  const isOwner = role === 'admin';
  const [invoices, setInvoices] = useState([]);
  const [error, setError] = useState(null);
  const load = useCallback(() => api.get('/billing/invoices').then(setInvoices).catch(setError), []);
  useEffect(() => { load(); }, [load]);

  const [issued, setIssued] = useState(null);
  const [billing, setBilling] = useState(null); // the waiting form open for billing
  const [waitingKey, setWaitingKey] = useState(0);
  const done = (inv) => { setIssued(inv); setBilling(null); setWaitingKey((k) => k + 1); load(); };

  return (
    <div className="space-y-6">
      {issued && (
        <Notice>
          Invoice <strong>{issued.number}</strong> issued for {rupees(issued.grandTotal)}.{' '}
          <button type="button" className="underline" onClick={() => openSignedLink(`/billing/invoices/${issued.id}/pdf-link`).catch(setError)}>Open PDF</button>
          <span className="text-white/70"> (ready a few seconds after issuing)</span>
          {' '}<button type="button" className="underline text-white/60" onClick={() => setIssued(null)}>Dismiss</button>
        </Notice>
      )}
      <WaitingToBill
        reloadKey={waitingKey}
        activeId={billing?.id}
        onBill={(w) => { setIssued(null); setBilling(billing?.id === w.id ? null : w); }}
        renderBill={(w) => <NewBill key={w.id} fromWaiting={w} onIssued={done} onClose={() => setBilling(null)} />}
      />
      <NewBill onIssued={done} />
      <Panel title="Recent invoices">
        <ErrorBox error={error} />
        <InvoiceList invoices={invoices} isOwner={isOwner} onChanged={load} />
      </Panel>
      {(isOwner || role === 'manager') && <Expenses isOwner={isOwner} />}
      {isOwner && <AccountantExports />}
    </div>
  );
}

/** What a bill from each consent form is made of, step by step. */
const STEPS = {
  piercing: [
    { key: 'service', label: 'Piercing', hint: 'The piercing done; pick its jewellery on each piercing below', match: (c) => c.kind === 'service' && c.category === 'piercing' },
    { key: 'aftercare', label: 'Aftercare', optional: true, match: (c) => c.category === 'aftercare' },
  ],
  tattoo: [
    { key: 'service', label: 'Tattoo', hint: 'Enter the price agreed with the artist below', match: (c) => c.kind === 'service' && c.category === 'tattoo' },
    { key: 'aftercare', label: 'Aftercare', optional: true, match: (c) => c.category === 'aftercare' },
  ],
  pmu: [
    { key: 'service', label: 'PMU', match: (c) => c.kind === 'service' && c.category === 'pmu' },
    { key: 'aftercare', label: 'Aftercare', optional: true, match: (c) => c.category === 'aftercare' },
  ],
};

/** The bill's steps for this kind of form: each shows what's been added, or a search limited to that step. */
/** Under the items: one button per kind of thing to add (another piercing, aftercare, anything else). */
function AddBar({ steps, items, onAdd }) {
  const [open, setOpen] = useState(null); // step key, or 'other'
  const kinds = [...steps.map((s) => ({ key: s.key, label: s.label, choices: items.filter(s.match) })), { key: 'other', label: 'something else', choices: items }]
    .filter((k) => k.choices.length);
  const current = kinds.find((k) => k.key === open);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {kinds.map((k) => (
          <Button key={k.key} variant={open === k.key ? 'primary' : 'secondary'} className="!py-1.5 !px-3 text-sm" onClick={() => setOpen(open === k.key ? null : k.key)}>
            + Add {k.label.toLowerCase()}
          </Button>
        ))}
      </div>
      {current && (
        <ItemSearch
          key={current.key}
          items={current.choices}
          value=""
          autoFocus
          placeholder={`Search ${current.label.toLowerCase()}…`}
          searchText={(i) => `${i.name} ${i.sku || ''} ${i.category}`}
          subtitle={(i) => [CATEGORY_LABEL[i.category], i.sku].filter(Boolean).join(' · ')}
          meta={(i) => (Number(i.price) > 0 ? rupees(i.price) : 'price on bill')}
          onChange={(id) => { if (id) { onAdd(id); setOpen(null); } }}
        />
      )}
    </div>
  );
}

/** One bill line: name (with who did it and an optional printed note), price, qty, discount, amount, remove. */
function LineRow({ line: l, priced, onChange, onRemove, performers, sub }) {
  const [note, setNote] = useState(Boolean(l.description && l.description !== l.name));
  return (
    <div className="grid grid-cols-12 gap-2 items-center">
      <div className="col-span-12 md:col-span-6 min-w-0">
        <div className={`text-sm ${sub ? 'pl-5 text-white/85' : 'font-medium'}`}>
          {sub && <span className="text-white/50">↳ Jewellery · </span>}{l.name}
          <span className="text-white/40 text-xs"> · GST {l.rate != null ? Number(l.rate) : '?'}%</span>
          {!note && <button type="button" className="ml-2 text-xs underline text-white/40 hover:text-white" onClick={() => setNote(true)}>+ note</button>}
        </div>
        {(note || (!sub && l.kind === 'service')) && (
          <div className={`mt-1 flex flex-wrap items-center gap-2 ${sub ? 'pl-5' : ''}`}>
            {/* Who did it: for commission and the artist's history. */}
            {!sub && l.kind === 'service' && (performers.length > 0
              ? (
                <Select className="!w-48 !py-1 text-sm" value={l.employeeId} onChange={(e) => onChange(l.key, { employeeId: e.target.value })} aria-label={`Artist for the ${l.name}`}>
                  <option value="">Artist…</option>
                  {performers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              )
              : <span className="text-xs text-amber-200">No artists to choose yet: add them in Staff (as artist, piercer or PMU artist).</span>)}
            {note && <Input className="flex-1 min-w-[10rem] !py-1 text-sm" placeholder="Note printed on the invoice" value={l.description === l.name ? '' : l.description} onChange={(e) => onChange(l.key, { description: e.target.value })} autoFocus={!l.description} />}
          </div>
        )}
      </div>
      <Input className={`col-span-4 md:col-span-2 !py-1.5 ${l.needsPrice && !(Number(l.unitPrice) > 0) ? '!border-amber-400 ring-1 ring-amber-400/60' : ''}`} aria-label={`Price of ${l.name}`} type="number" min="0" step="0.01" value={l.unitPrice} placeholder={l.needsPrice ? 'Price agreed' : 'Price'} onChange={(e) => onChange(l.key, { unitPrice: e.target.value })} />
      <Input className="col-span-3 md:col-span-1 !py-1.5" aria-label={`Quantity of ${l.name}`} type="number" min="1" step="1" value={l.quantity} onChange={(e) => onChange(l.key, { quantity: e.target.value })} />
      <div className="col-span-5 md:col-span-3 flex items-center justify-end gap-2">
        <span className="tabular-nums text-sm">{rupees((Number(l.unitPrice) || 0) * (Number(l.quantity) || 1))}</span>
        <button type="button" className="w-8 h-8 rounded-lg text-white/50 hover:text-white hover:bg-white/10" onClick={() => onRemove(l.key)} aria-label={`Remove ${l.name}`} title="Remove">✕</button>
      </div>
    </div>
  );
}

const CATEGORY_LABEL = { piercing: 'Piercing', tattoo: 'Tattoo', pmu: 'PMU', jewelry: 'Jewellery', aftercare: 'Aftercare', other: 'Other' };

/** The New bill panel, or (inline) a box under the waiting client with a Close button. */
function Wrap({ inline, onClose, children }) {
  if (!inline) return <Panel title="New bill" actions={<span className="text-xs text-white/50">For sales without a consent form, e.g. jewellery only</span>}>{children}</Panel>;
  return (
    <div className="rounded-xl border border-white/15 bg-black/30 p-4 mt-3">
      <div className="flex justify-between items-center mb-3">
        <h3 className="font-semibold">Bill</h3>
        <Button variant="secondary" onClick={onClose}>Close</Button>
      </div>
      {children}
    </div>
  );
}

/**
 * The bill form. Opened under a client in "Waiting to be billed" (fromWaiting: filled from their consent form),
 * or blank in the New bill panel for sales without a form (e.g. jewellery only).
 */
function NewBill({ onIssued, fromWaiting, onClose }) {
  const [matches, setMatches] = useState([]);
  const [customer, setCustomer] = useState(null);
  const [advances, setAdvances] = useState([]);
  const [adding, setAdding] = useState(null);
  const [optIn, setOptIn] = useState(false);
  const [fromForm, setFromForm] = useState(null); // the consent form this bill is for
  const [catalog, setCatalog] = useState([]);
  const [stockItems, setStockItems] = useState([]); // photos and stock counts for products
  const [pickKey, setPickKey] = useState(0);
  const [search, setSearch] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [lines, setLines] = useState([]);
  const [billDiscount, setBillDiscount] = useState({ value: '', mode: 'rs' }); // rs | pct
  const [cashOff, setCashOff] = useState(true); // cash discount worth the GST, when paying in cash
  const [pti, setPti] = useState(null); // prices include tax (from the preview)
  const [payments, setPayments] = useState([{ method: 'upi', reference: '', amount: '' }]);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loyalty, setLoyalty] = useState(null);
  const [performers, setPerformers] = useState([]);
  const [redeemable, setRedeemable] = useState(null);

  useEffect(() => {
    api.get('/catalog').then(setCatalog).catch(setError);
    api.get('/inventory/products').then(setStockItems).catch(() => setStockItems([]));
    api.get('/staff/performers').then(setPerformers).catch(() => setPerformers([]));
  }, []);

  useEffect(() => {
    setLoyalty(null);
    setAdvances([]);
    if (customerId) {
      api.get(`/loyalty/customers/${customerId}`).then(setLoyalty).catch(() => setLoyalty(null));
      api.get(`/clients/${customerId}/advances`).then(setAdvances).catch(() => setAdvances([]));
    }
  }, [customerId]);

  // Search clients on the server as you type.
  useEffect(() => {
    const q = search.trim();
    if (!q || customerId) { setMatches([]); return undefined; }
    const t = setTimeout(() => api.get(`/clients?q=${encodeURIComponent(q)}`).then((r) => setMatches(r.clients.slice(0, 8))).catch(() => setMatches([])), 200);
    return () => clearTimeout(t);
  }, [search, customerId]);

  const choose = (c) => { setCustomer(c); setCustomerId(c.id); setSearch(c.name); setAdding(null); setOptIn(false); setFromForm(null); };

  /** Starts the bill from a signed consent form: client, suggested items and who did them. */
  const billFromForm = (w) => {
    choose(w.customer);
    setFromForm(w);
    let start = w.suggestion.lines.map((l, i) => {
      const item = catalog.find((c) => c.id === l.catalogItemId);
      return { key: Date.now() + i, catalogItemId: l.catalogItemId, name: l.name, description: l.description || '', unitPrice: String(l.price), quantity: '1', discount: '', kind: l.kind, category: item?.category, rate: item?.currentTaxRate?.ratePct, employeeId: l.employeeId ? String(l.employeeId) : '' };
    });
    // Jewellery chosen on the form comes right after its piercing: tie it to that piercing.
    let lastPiercing = null;
    start = start.map((l) => {
      if (l.kind === 'service' && l.category === 'piercing') { lastPiercing = l.key; return l; }
      return l.category === 'jewelry' && lastPiercing ? { ...l, forKey: lastPiercing } : l;
    });
    // Tattoos are priced per piece: add the tattoo service with no price, to fill in with the price agreed.
    if (w.type === 'tattoo' && !start.length) {
      const tattoos = catalog.filter((c) => c.kind === 'service' && c.category === 'tattoo');
      const item = tattoos.find((c) => /custom|per piece/i.test(c.name)) || tattoos[0];
      // One line per tattoo on the form, each with its placement and its own agreed price.
      const places = w.tattoos?.length ? w.tattoos : [w.summary || ''];
      if (item) start = places.map((place, n) => ({ key: Date.now() + n, catalogItemId: item.id, name: item.name, description: place ? `Tattoo: ${place}` : '', unitPrice: '', needsPrice: true, quantity: '1', discount: '', kind: item.kind, rate: item.currentTaxRate?.ratePct, employeeId: w.suggestion?.artist ? String(w.suggestion.artist.id) : '' }));
    }
    setLines(start);
    setPayments([{ method: 'upi', reference: '', amount: '' }]);
  };
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    if (fromWaiting && !filled && catalog.length) { billFromForm(fromWaiting); setFilled(true); }
  }, [fromWaiting, filled, catalog]); // eslint-disable-line react-hooks/exhaustive-deps
  const addClient = async () => {
    try { choose(await api.post('/clients', { name: adding.name, phone: adding.phone })); } catch (e) { setError(e); }
  };
  const applyAdvance = (a) => {
    const others = payments.filter((p) => Number(p.amount) > 0 || p.method === 'advance');
    const usedElsewhere = others.reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const amount = Math.min(a.left, Math.max(0, total - usedElsewhere));
    setPayments([{ method: 'advance', advanceId: a.id, reference: '', amount: String(amount) }, ...others.filter((p) => p.method !== 'advance' || p.advanceId !== a.id)]);
  };

  useEffect(() => {
    setRedeemable(null);
    if (customerId && preview) {
      api.get(`/loyalty/customers/${customerId}/redeemable?taxable=${preview.totals.taxableTotal}`).then(setRedeemable).catch(() => setRedeemable(null));
    }
  }, [customerId, preview]);

  // Redeeming points: kept as a 'points' payment (as the invoice records it), shown by the totals, not as a method.
  const [pointsToUse, setPointsToUse] = useState('');
  const pointValue = redeemable?.pointValueRupees ?? 1;
  const redeemedRow = payments.find((p) => p.method === 'points');
  const undoPoints = () => setPayments((ps) => { const rest = ps.filter((p) => p.method !== 'points'); return rest.length ? rest : [{ method: 'upi', reference: '', amount: '' }]; });
  const applyPoints = () => {
    const others = payments.filter((p) => p.method !== 'points');
    const n = Math.min(redeemable.max, Math.max(redeemable.minimum, Math.floor(Number(pointsToUse) || redeemable.max)));
    const rupees = Math.round(n * pointValue * 100) / 100;
    const rest = Math.max(0, Math.round((total - rupees) * 100) / 100);
    setPayments([{ method: 'points', reference: '', amount: String(rupees) }, ...(others.length ? others : [{ method: 'upi', reference: '', amount: '' }]).map((p, i) => (i === 0 ? { ...p, amount: String(rest) } : p))]);
  };


  // Re-price whenever the lines change.
  // Paying in cash (no UPI or card): a discount worth the GST, so the client pays the price before GST.
  // GST is still shown and charged on the invoice (on the reduced amount); the studio gives up that much margin.
  // Split with UPI/card: only the cash part goes without GST, so the discount is that share of the full one.
  const payingCash = payments.some((p) => p.method === 'cash');
  const allCash = payingCash && !payments.some((p) => ['upi', 'card'].includes(p.method));
  const cashPaid = payments.filter((p) => p.method === 'cash').reduce((t, p) => t + (Number(p.amount) || 0), 0);
  const manual = discountTotal(lines, billDiscount);
  const full = payingCash && cashOff && pti !== null ? cashDiscount(lines, manual, pti) : { d: 0, pre: 0 };
  const cashPart = allCash ? full.d : full.pre > 0 ? Math.round(full.d * Math.min(1, cashPaid / full.pre) * 100) / 100 : 0;
  const effDiscount = { value: String(Math.round((manual + cashPart) * 100) / 100), mode: 'rs' };
  useEffect(() => {
    if (!lines.length) { setPreview(null); return undefined; }
    const t = setTimeout(() => {
      api.post('/billing/invoices/preview', { lines: spreadDiscount(lines, effDiscount).map(toLine) }).then((p) => { setPreview(p); setPti(Boolean(p.pricesIncludeTax)); setError(null); }).catch(setError);
    }, 250);
    return () => clearTimeout(t);
  }, [lines, effDiscount.value]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = preview ? Number(preview.totals.grandTotal) : 0;
  const paid = payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const remaining = Math.round((total - paid) * 100) / 100;

  const addItem = (id, forKey) => {
    const item = catalog.find((c) => String(c.id) === String(id));
    if (!item) return;
    // A service without a set price (e.g. tattoo) is priced on the bill: it must be typed before issuing.
    const quoted = item.kind === 'service' && !(Number(item.price) > 0);
    const line = { key: Date.now(), catalogItemId: item.id, name: item.name, description: '', unitPrice: quoted ? '' : String(Number(item.price)), needsPrice: quoted, quantity: '1', discount: '', kind: item.kind, category: item.category, rate: item.currentTaxRate?.ratePct, employeeId: '', ...(forKey ? { forKey } : {}) };
    setLines((l) => {
      if (!forKey) return [...l, line];
      // Right after the piercing (and any jewellery already on it).
      let at = l.findIndex((x) => x.key === forKey);
      while (at + 1 < l.length && l[at + 1].forKey === forKey) at += 1;
      return [...l.slice(0, at + 1), line, ...l.slice(at + 1)];
    });
  };
  // Removing a piercing removes the jewellery tied to it.
  const removeLine = (key) => setLines((x) => x.filter((y) => y.key !== key && y.forKey !== key));
  const updateLine = (key, patch) => setLines((l) => l.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  const issue = async () => {
    setBusy(true);
    setError(null);
    try {
      // Record WhatsApp consent first, so the bill and aftercare go out on WhatsApp.
      if (optIn && customer && customer.whatsappOptIn !== true) await api.patch(`/clients/${customerId}`, { whatsappOptIn: true });
      const inv = await api.post('/billing/invoices', {
        customerId: Number(customerId),
        lines: spreadDiscount(lines, effDiscount).map(toLine),
        ...(fromForm && fromForm.customer.id === Number(customerId) ? { consentSubmissionId: fromForm.id } : {}),
        payments: payments.filter((p) => Number(p.amount) > 0).map((p) => ({ method: p.method, amount: Number(p.amount), ...(p.method === 'advance' ? { advanceId: p.advanceId } : {}), ...(p.reference && !['points', 'advance'].includes(p.method) ? { reference: p.reference } : {}) })),
      });
      setLines([]); setBillDiscount({ value: '', mode: 'rs' }); setCashOff(true); setPayments([{ method: 'upi', reference: '', amount: '' }]); setCustomerId(''); setCustomer(null); setSearch(''); setLoyalty(null); setAdvances([]);
      setFromForm(null);
      onIssued(inv);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const missingPrice = lines.find((l) => l.needsPrice && !(Number(l.unitPrice) > 0));
  // Services and products to bill, with each product's photo and stock (services first).
  const stockById = new Map(stockItems.map((p) => [p.id, p]));
  const ORDER = ['piercing', 'tattoo', 'pmu', 'jewelry', 'aftercare', 'other'];
  const billable = catalog
    .map((c) => { const p = c.productId ? stockById.get(c.productId) : null; return { ...c, imageUrl: p?.imageUrl ?? null, onHand: p ? p.available : null, sku: p?.sku }; })
    .sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category) || a.name.localeCompare(b.name));

  return (
    <Wrap inline={Boolean(fromWaiting)} onClose={onClose}>
      <div className="space-y-5">
        {fromForm && !fromWaiting && (
          <p className="text-sm rounded-lg bg-white/5 border border-white/10 px-3 py-2">
            Billing {fromForm.customer.name}'s {fromForm.type === 'pmu' ? 'PMU' : fromForm.type} form{fromForm.summary ? ` (${fromForm.summary})` : ''}. Check the items and prices, then take payment.
            {!fromWaiting && <>{' '}<button type="button" className="underline text-white/70" onClick={() => { setFromForm(null); setLines([]); }}>Clear</button></>}
          </p>
        )}
        <ErrorBox error={error} />

        {/* Under a waiting client the client and form are already shown above: only their points. */}
        {fromWaiting && loyalty && <p className="text-sm text-white/60">{loyalty.tier.name} tier · {loyalty.available} points{loyalty.pending ? ` (+${loyalty.pending} pending)` : ''}</p>}
        {!fromWaiting && <div className="grid md:grid-cols-2 gap-4">
          <Label label="Client" hint={customer ? `${customer.name} · ${formatPhone(customer.phone)}${loyalty ? ` · ${loyalty.tier.name} tier · ${loyalty.available} points${loyalty.pending ? ` (+${loyalty.pending} pending)` : ''}` : ''}` : 'Search by name or phone'}>
            <Input value={search} onChange={(e) => { setSearch(e.target.value); setCustomerId(''); setCustomer(null); }} placeholder="Search clients…" />
            {!customerId && search.trim().length >= 2 && (
              <ul className="mt-1 rounded-lg bg-black/70 border border-white/15 divide-y divide-white/10">
                {matches.map((c) => (
                  <li key={c.id}>
                    <button type="button" className="w-full text-left px-3 py-2 hover:bg-white/10" onClick={() => choose(c)}>
                      {c.name} <span className="text-white/50">· {formatPhone(c.phone)}</span>
                    </button>
                  </li>
                ))}
                <li>
                  {adding ? (
                    <div className="p-2 flex flex-wrap gap-2 items-center">
                      <Input className="!w-40" placeholder="Name" value={adding.name} onChange={(e) => setAdding({ ...adding, name: e.target.value })} />
                      <PhoneInput className="w-80" value={adding.phone} onChange={(v) => setAdding({ ...adding, phone: v })} />
                      <Button onClick={addClient} disabled={!adding.name.trim() || !phoneLooksValid(adding.phone)}>Add</Button>
                    </div>
                  ) : (
                    <button type="button" className="w-full text-left px-3 py-2 hover:bg-white/10 text-white/80" onClick={() => setAdding({ name: /\d/.test(search) ? '' : search.trim(), phone: /\d/.test(search) ? search.replace(/[^\d+]/g, '') : '' })}>+ Add a new client</button>
                  )}
                </li>
              </ul>
            )}
          </Label>
          {fromWaiting && STEPS[fromWaiting.type] ? <div /> : <Label label="Add an item" hint="Type a service or product, e.g. helix, labret, aftercare">
            <ItemSearch
              key={pickKey}
              items={billable}
              value=""
              placeholder="Search services and products"
              searchText={(i) => `${i.name} ${CATEGORY_LABEL[i.category] || i.category} ${i.sku || ''}`}
              subtitle={(i) => [CATEGORY_LABEL[i.category] || i.category, i.sku].filter(Boolean).join(' · ')}
              meta={(i) => <>{Number(i.price) > 0 ? rupees(i.price) : 'price on bill'}{i.onHand != null && <span className={`block ${Number(i.onHand) > 0 ? 'text-white/50' : 'text-rose-300'}`}>{Number(i.onHand) > 0 ? `${Number(i.onHand)} in stock` : 'none in stock'}</span>}</>}
              onChange={(id) => { if (id) { addItem(id); setPickKey((k) => k + 1); } }}
            />
          </Label>}
        </div>}

        {lines.length > 0 && (
          <div className="rounded-xl border border-white/10 overflow-hidden">
            <div className="hidden md:grid grid-cols-12 gap-2 px-3 py-2 text-xs uppercase tracking-wide text-white/50 border-b border-white/10">
              <span className="col-span-6">Item</span><span className="col-span-2">Price ₹</span><span className="col-span-1">Qty</span><span className="col-span-3 text-right pr-10">Amount</span>
            </div>
            <div className="divide-y divide-white/10">
              {lines.map((l, i) => {
                if (l.forKey && lines.some((x) => x.key === l.forKey)) return null; // shown inside its piercing
                const isPiercing = l.kind === 'service' && l.category === 'piercing';
                const jewellery = lines.map((x, j) => ({ x, j })).filter(({ x }) => x.forKey === l.key);
                return (
                  <div key={l.key} className="px-3 py-2.5 space-y-2">
                    <LineRow line={l} priced={preview?.lines?.[i]} onChange={updateLine} onRemove={removeLine} performers={performers} />
                    {isPiercing && (
                      <PiercingJewellery
                        piercing={l}
                        items={billable.filter((c) => c.category === 'jewelry')}
                        lines={jewellery}
                        priced={preview?.lines}
                        onAdd={(id) => addItem(id, l.key)}
                        onChange={updateLine}
                        onRemove={removeLine}
                        own={Boolean(l.ownJewellery)}
                        onOwn={(v) => updateLine(l.key, { ownJewellery: v })}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {fromWaiting && STEPS[fromWaiting.type] && (
          <AddBar steps={STEPS[fromWaiting.type]} items={billable} onAdd={addItem} />
        )}
        {preview && (
          <div className="grid md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <h3 className="font-semibold">Payment</h3>
              {payments.map((p, i) => p.method === 'points' ? null : (
                <div key={i} className="grid grid-cols-12 gap-2 items-center">
                  <Select className="col-span-5" value={p.method} disabled={p.method === 'advance'} onChange={(e) => setPayments(payments.map((x, j) => (j === i ? { ...x, method: e.target.value } : x)))}>
                    {p.method === 'advance' ? <option value="advance">Advance</option> : METHODS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                  </Select>
                  <Input className="col-span-4" type="number" min="0" step="0.01" placeholder="Amount" value={p.amount} onChange={(e) => setPayments(payments.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
                  <span className="col-span-3 text-xs text-white/50">{p.method === 'advance' ? `Advance #${p.advanceId}` : p.method === 'points' ? `1 point = ₹${redeemable?.pointValueRupees ?? 1}` : ''}{payments.filter((x) => x.method !== 'points').length > 1 && <button type="button" className="ml-2 underline" onClick={() => setPayments(payments.filter((_, j) => j !== i))}>remove</button>}</span>
                </div>
              ))}
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => setPayments(payments.map((p, i) => (i === payments.length - 1 ? { ...p, amount: String(Math.max(0, Number(p.amount || 0) + remaining)) } : p)))}>Fill remaining</Button>
                <Button variant="secondary" onClick={() => setPayments([...payments, { method: 'cash', reference: '', amount: '' }])}>Split payment</Button>
                {advances.filter((a) => !payments.some((p) => p.method === 'advance' && p.advanceId === a.id)).map((a) => (
                  <Button key={a.id} variant="secondary" onClick={() => applyAdvance(a)}>Use advance {rupees(a.left)}</Button>
                ))}
              </div>
            </div>
            <div className="space-y-1 text-sm tabular-nums">
              <div className="flex items-center justify-between gap-2 pb-2">
                <span>Discount on the bill</span>
                <div className="flex items-center gap-1.5">
                  <Input className="!w-28 !py-1 text-right" aria-label="Discount on the bill" type="number" min="0" step="0.01" placeholder="0" value={billDiscount.value} onChange={(e) => setBillDiscount({ ...billDiscount, value: e.target.value })} />
                  <div className="flex rounded-lg border border-white/15 overflow-hidden text-xs" role="group" aria-label="Discount in">
                    {[['rs', '₹'], ['pct', '%']].map(([m, t]) => (
                      <button key={m} type="button" aria-pressed={billDiscount.mode === m} onClick={() => setBillDiscount({ ...billDiscount, mode: m })} className={`px-2 py-1.5 ${billDiscount.mode === m ? 'bg-white text-black' : 'hover:bg-white/10'}`}>{t}</button>
                    ))}
                  </div>
                </div>
              </div>
              {(manual > 0 || cashPart > 0) && <Row k="Items before discount" v={rupees(lines.reduce((t, l) => t + (Number(l.unitPrice) || 0) * (Number(l.quantity) || 1), 0))} />}
              {manual > 0 && <Row k="Discount" v={`− ${rupees(manual)}`} />}
              {cashPart > 0 && <Row k={allCash ? 'Cash discount (worth the GST)' : 'Cash discount (GST on the cash part)'} v={`− ${rupees(cashPart)}`} />}
              {payingCash && (
                <label className="flex items-center gap-2 text-xs text-white/60 py-1">
                  <input type="checkbox" checked={cashOff} onChange={(e) => setCashOff(e.target.checked)} /> Cash discount worth the GST
                </label>
              )}
              <Row k="Taxable value" v={rupees(preview.totals.taxableTotal)} />
              <Row k="CGST" v={rupees(preview.totals.cgstTotal)} />
              <Row k="SGST" v={rupees(preview.totals.sgstTotal)} />
              {Number(preview.totals.roundOff) !== 0 && <Row k="Round off" v={rupees(preview.totals.roundOff)} />}
              <Row k={<strong>Total</strong>} v={<strong className="text-lg">{rupees(total)}</strong>} />
              {redeemable && redeemable.available > 0 && (
                <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 my-2 text-sm">
                  {redeemedRow ? (
                    <div className="flex items-center justify-between gap-2">
                      <span>Loyalty points redeemed · {Math.round(Number(redeemedRow.amount) / pointValue)} points <button type="button" className="ml-1 underline text-white/50 hover:text-white" onClick={undoPoints}>undo</button></span>
                      <span className="tabular-nums">− {rupees(redeemedRow.amount)}</span>
                    </div>
                  ) : redeemable.max > 0 ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex-1 min-w-[10rem]">{redeemable.available} points available <span className="text-white/50">(up to {redeemable.max} on this bill, 1 point = ₹{pointValue})</span></span>
                      <Input className="!w-24 !py-1 text-right" type="number" min={redeemable.minimum} max={redeemable.max} step="1" aria-label="Points to redeem" placeholder={String(redeemable.max)} value={pointsToUse} onChange={(e) => setPointsToUse(e.target.value)} />
                      <Button variant="secondary" className="!py-1.5 !px-3 text-sm" onClick={applyPoints}>Redeem</Button>
                    </div>
                  ) : (
                    <span className="text-white/60">{redeemable.available} points available. They can be redeemed once at least {redeemable.minimum} fit within this bill's limit.</span>
                  )}
                </div>
              )}
              <Row k="Paid" v={rupees(paid)} />
              {remaining !== 0 && <Row k={remaining > 0 ? 'Still to collect' : 'Overpaid by'} v={<span className="text-amber-200">{rupees(Math.abs(remaining))}</span>} />}
              {customer && customer.whatsappOptIn !== true && (
                <label className="flex items-start gap-2 text-sm mt-3">
                  <input type="checkbox" className="mt-1" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} />
                  <span>{customer.whatsappOptIn === false ? 'Client opted out of WhatsApp. Tick only if they now agree to messages again.' : 'Client agrees to get WhatsApp messages (bill, aftercare, reminders and offers). Ask them; without this, no WhatsApp is sent.'}</span>
                </label>
              )}
              <Button className="w-full mt-3" busy={busy} disabled={!customerId || missingPrice || remaining !== 0} onClick={issue}>
                {!customerId ? 'Choose a client' : missingPrice ? `Enter the price for ${missingPrice.name}` : remaining !== 0 ? 'Payments must match the total' : `Issue invoice for ${rupees(total)}`}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Wrap>
  );
}

/** Under a piercing on the bill: the jewellery put in for it (from our stock), or "client's own". */
function PiercingJewellery({ piercing, items, lines, priced, onAdd, onChange, onRemove, own, onOwn }) {
  const [pick, setPick] = useState(0);
  const [adding, setAdding] = useState(false);
  return (
    <div className="space-y-2">
      {lines.map(({ x, j }) => <LineRow key={x.key} line={x} priced={priced?.[j]} onChange={onChange} onRemove={onRemove} performers={[]} sub />)}
      {own && !lines.length && (
        <p className="pl-5 text-sm text-white/60">↳ Jewellery · Client's own <button type="button" className="ml-1 underline text-white/40 hover:text-white" onClick={() => onOwn(false)}>change</button></p>
      )}
      {!own && !lines.length && !adding && (
        <p className="pl-5 text-sm text-white/60">↳ Jewellery:
          <button type="button" className="ml-2 underline text-white hover:text-white/80" onClick={() => setAdding(true)}>choose from stock</button>
          <span className="mx-1.5 text-white/30">or</span>
          <button type="button" className="underline text-white hover:text-white/80" onClick={() => onOwn(true)}>client's own</button>
        </p>
      )}
      {lines.length > 0 && !adding && (
        <p className="pl-5"><button type="button" className="text-xs underline text-white/40 hover:text-white" onClick={() => setAdding(true)}>+ more jewellery for this piercing</button></p>
      )}
      {adding && (
        <div className="pl-5 flex gap-2 items-start">
          <div className="flex-1">
            <ItemSearch
              key={pick}
              items={items}
              value=""
              autoFocus
              placeholder={`Jewellery for the ${piercing.name.toLowerCase()}…`}
              searchText={(i) => `${i.name} ${i.sku || ''}`}
              subtitle={(i) => i.sku}
              meta={(i) => <>{rupees(i.price)}{i.onHand != null && <span className={`block ${Number(i.onHand) > 0 ? 'text-white/50' : 'text-rose-300'}`}>{Number(i.onHand) > 0 ? `${Number(i.onHand)} in stock` : 'none in stock'}</span>}</>}
              onChange={(id) => { if (id) { onAdd(id); setPick((k) => k + 1); setAdding(false); } }}
            />
          </div>
          <Button variant="secondary" className="!py-1.5 !px-3 text-sm" onClick={() => setAdding(false)}>Cancel</Button>
        </div>
      )}
    </div>
  );
}

/**
 * Extra discount (after any bill discount) that brings the total down to the items' price before GST.
 * Prices exclude GST: total = sum of g x (1 + r); the discount is scaled so the total equals sum of g.
 * Prices include GST: the price before GST is sum of g / (1 + r); the discount is the difference.
 */
function cashDiscount(lines, manual, pricesIncludeTax) {
  const rows = lines.map((l) => ({ g: (Number(l.unitPrice) || 0) * (Number(l.quantity) || 1), r: (Number(l.rate) || 0) / 100 }));
  const G = rows.reduce((t, x) => t + x.g, 0);
  if (!(G > 0)) return { d: 0, pre: 0 };
  const left = (G - manual) / G; // share of each line left after the bill discount
  const net = rows.map((x) => ({ g: x.g * left, r: x.r }));
  const Gn = net.reduce((t, x) => t + x.g, 0);
  // d: discount (in price terms) for an all-cash bill; pre: what the client then pays (the price before GST).
  let d; let pre;
  if (pricesIncludeTax) { pre = net.reduce((t, x) => t + x.g / (1 + x.r), 0); d = Gn - pre; }
  else { const withTax = net.reduce((t, x) => t + x.g * (1 + x.r), 0); pre = Gn; d = withTax > 0 ? Gn * (1 - Gn / withTax) : 0; }
  return { d: Math.max(0, Math.round(d * 100) / 100), pre };
}

/** The bill discount in rupees (a % is of the items' total), never more than the items cost. */
function discountTotal(lines, d) {
  const gross = lines.reduce((t, l) => t + (Number(l.unitPrice) || 0) * (Number(l.quantity) || 1), 0);
  const v = Number(d.value) || 0;
  if (!(v > 0) || !(gross > 0)) return 0;
  return Math.round(Math.min(gross, d.mode === 'pct' ? (gross * Math.min(v, 100)) / 100 : v) * 100) / 100;
}

/**
 * Spreads the bill discount over the lines in proportion to each line's amount (GST is then worked out on the
 * reduced amounts, as the law expects for a discount shown on the invoice). Paise left over go on the largest line.
 */
function spreadDiscount(lines, d) {
  const total = discountTotal(lines, d);
  const gross = lines.map((l) => (Number(l.unitPrice) || 0) * (Number(l.quantity) || 1));
  const sum = gross.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return lines.map((l) => ({ ...l, discount: '' }));
  const parts = gross.map((g) => Math.floor((total * g * 100) / sum) / 100);
  const left = Math.round((total - parts.reduce((a, b) => a + b, 0)) * 100) / 100;
  const big = gross.indexOf(Math.max(...gross));
  parts[big] = Math.round((parts[big] + left) * 100) / 100;
  return lines.map((l, i) => ({ ...l, discount: parts[i] > 0 ? String(parts[i]) : '' }));
}

// map(toLine) passes the whole list: jewellery tied to a piercing says which line it belongs to (printed as one).
const toLine = (l, _i, all = []) => ({
  ...(l.forKey && all.findIndex((x) => x.key === l.forKey) >= 0 ? { withLine: all.findIndex((x) => x.key === l.forKey) } : {}),
  catalogItemId: l.catalogItemId,
  ...(l.description.trim() ? { description: l.description.trim() } : {}),
  ...(l.unitPrice !== '' ? { unitPrice: Number(l.unitPrice) } : l.needsPrice ? { unitPrice: 0 } : {}),
  quantity: Number(l.quantity) || 1,
  ...(Number(l.discount) > 0 ? { discount: Number(l.discount) } : {}),
  ...(l.employeeId ? { employeeId: Number(l.employeeId) } : {}),
});

const Row = ({ k, v }) => (
  <div className="flex justify-between gap-4"><span className="text-white/70">{k}</span><span>{v}</span></div>
);

function InvoiceList({ invoices, isOwner, onChanged }) {
  const [cancelling, setCancelling] = useState(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);

  const cancel = async () => {
    try {
      await api.post(`/billing/invoices/${cancelling}/cancel`, { reason });
      setCancelling(null); setReason('');
      onChanged();
    } catch (e) {
      setError(e);
    }
  };

  return (
    <div className="space-y-3">
      <ErrorBox error={error} />
      {cancelling && (
        <div className="flex flex-wrap gap-2 items-end bg-rose-500/10 border border-rose-300/30 rounded-lg p-3">
          <Label className="flex-1 min-w-[240px]" label="Why is this invoice being cancelled?"><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Label>
          <Button variant="danger" disabled={reason.trim().length < 5} onClick={cancel}>Cancel invoice</Button>
          <Button variant="secondary" onClick={() => setCancelling(null)}>Keep it</Button>
        </div>
      )}
      <DataTable
        rows={invoices}
        empty="No invoices yet."
        columns={[
          { key: 'number', label: 'Invoice', render: (r) => <span className="font-mono">{r.number}</span> },
          { key: 'date', label: 'Date', render: (r) => day(r.invoiceDate) },
          { key: 'client', label: 'Client', render: (r) => r.customerSnapshot?.name },
          { key: 'total', label: 'Total', right: true, render: (r) => rupees(r.grandTotal) },
          { key: 'paid', label: 'Paid by', render: (r) => r.payments.map((p) => p.method.toUpperCase()).join(' + ') },
          { key: 'status', label: '', render: (r) => (r.status === 'cancelled' ? <Badge tone="danger">Cancelled</Badge> : null) },
          {
            key: 'actions', label: '', render: (r) => (
              <div className="flex gap-2 justify-end">
                <Button variant="secondary" onClick={() => openSignedLink(`/billing/invoices/${r.id}/pdf-link`).catch(setError)}>PDF</Button>
                {isOwner && r.status === 'issued' && <Button variant="secondary" onClick={() => setCancelling(r.id)}>Cancel</Button>}
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}

function AccountantExports() {
  const [month, setMonth] = useState(todayIndia().slice(0, 7));
  const [error, setError] = useState(null);
  const [old, setOld] = useState(null); // the month's bills from the old system (in Zoho Books)
  useEffect(() => { setOld(null); api.get(`/reports/accountant/old-system?month=${month}`).then(setOld).catch(() => {}); }, [month]);
  const download = async (kind) => {
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/reports/accountant/${kind}?month=${month}`, { headers: { Authorization: `Bearer ${getAuthToken()}` } });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || 'Could not download the report');
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = `${kind}-${month}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e);
    }
  };
  return (
    <Panel title="Files for the accountant">
      <div className="space-y-3">
        <ErrorBox error={error} />
        <Label label="Month" className="max-w-xs"><Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></Label>
        {old?.invoices > 0 && (
          <Notice>
            {old.invoices} bill{old.invoices === 1 ? ' was' : 's were'} made in the old system this month{old.lastOldBill ? ` (up to ${day(old.lastOldBill)})` : ''}.
            They are in Zoho Books: download those from Zoho. The files below cover bills made in Studio OS. Expenses from both are in the expense register.
          </Notice>
        )}
        <div className="flex flex-wrap gap-2">
          {REPORTS.map(([k, t]) => <Button key={k} variant="secondary" onClick={() => download(k)}>{t} (CSV)</Button>)}
        </div>
      </div>
    </Panel>
  );
}

const TYPE_NAME = { tattoo: 'Tattoo', piercing: 'Piercing', pmu: 'PMU' };

/** Clients who signed a consent form and haven't been billed: start their bill in one tap. */
function WaitingToBill({ onBill, reloadKey, activeId, renderBill }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState(null);
  const load = useCallback(() => api.get('/billing/waiting').then(setRows).catch(setError), []);
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [load, reloadKey]);
  const dismiss = async (w) => {
    const reason = window.prompt(`Not billing ${w.customer.name}? Say why (e.g. left before the service):`);
    if (!reason || reason.trim().length < 3) return;
    try { await api.post(`/billing/waiting/${w.id}/dismiss`, { reason: reason.trim() }); load(); } catch (e) { setError(e); }
  };
  if (!rows.length && !error) return null;
  return (
    <Panel title={`Waiting to be billed (${rows.length})`}>
      <ErrorBox error={error} />
      <p className="text-sm text-white/60 mb-3">Clients who signed a consent form in the last 14 days and haven't been billed since.</p>
      <ul className="divide-y divide-white/10">
        {rows.map((w) => (
          <li key={w.id} className="py-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="font-medium">{w.customer.name} <span className="text-white/50 text-sm">· {formatPhone(w.customer.phone)}</span></div>
              <div className="text-sm text-white/70">
                {TYPE_NAME[w.type]}{w.summary ? `: ${w.summary}` : ''}{w.artistName ? ` · ${w.artistName}` : ''} · signed {new Date(w.signedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
              </div>
              {w.suggestion.lines.length > 0
                ? <div className="text-xs text-white/50">Suggested: {w.suggestion.lines.map((l) => `${l.name} ${rupees(l.price)}`).join(' + ')}</div>
                : <div className="text-xs text-white/50">{w.type === 'tattoo' ? 'Tattoo: add the item and price agreed with the artist.' : 'No matching service found; add it from the list.'}</div>}
            </div>
            {w.needsReview && <Badge tone="warn">Artist check pending</Badge>}
            <div className="flex gap-2">
              <Button variant={activeId === w.id ? 'secondary' : 'primary'} onClick={() => onBill(w)}>{activeId === w.id ? 'Hide bill' : 'Bill'}</Button>
              <Button variant="secondary" onClick={() => dismiss(w)}>Not billing</Button>
            </div>
          </div>
          {activeId === w.id && renderBill(w)}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
