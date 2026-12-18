import React, { useCallback, useEffect, useState } from 'react';
import { api, todayIndia } from '../api';
import { Badge, Button, CopyField, DataTable, ErrorBox, Input, Label, Notice, Panel, Select, Textarea } from '../components/ui';
import PhoneInput from '../components/PhoneInput';

/** Owner-only setup: studio details on invoices, tax rates, catalog, stock items, supplies per service, tablets. */
export default function StudioSettingsTab() {
  return (
    <div className="space-y-6">
      <StudioDetails />
      <TaxRates />
      <Catalog />
      <StockItems />
      <Tablets />
      <StudioTabletPin />
      <LoyaltyRules />
      <WhatsAppSettings />
      <AssistantSettings />
      <SummarySettings />
      <FollowUpSettings />
    </div>
  );
}

function StudioDetails() {
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    api.get('/settings/studio').then((s) => setForm(s || { legalName: '', addressLine1: '', pricesIncludeTax: true, invoicePrefix: 'IA', creditNotePrefix: 'IACN' })).catch(setError);
  }, []);
  if (!form) return <ErrorBox error={error} />;
  const set = (k) => (e) => { setSaved(false); setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }); };
  const save = async (e) => {
    e.preventDefault();
    setError(null);
    const keys = ['legalName', 'tradeName', 'gstin', 'addressLine1', 'addressLine2', 'city', 'pincode', 'phone', 'email', 'invoicePrefix', 'creditNotePrefix', 'pricesIncludeTax', 'invoiceFooter'];
    const body = Object.fromEntries(keys.filter((k) => form[k] !== null && form[k] !== undefined && form[k] !== '').map((k) => [k, form[k]]));
    try { setForm(await api.put('/settings/studio', body)); setSaved(true); } catch (err) { setError(err); }
  };
  return (
    <Panel title="Studio details on invoices">
      <form onSubmit={save} className="space-y-3">
        <ErrorBox error={error} />
        {saved && <Notice>Saved. New invoices use these details; past invoices keep what they were issued with.</Notice>}
        <div className="grid md:grid-cols-3 gap-3">
          <Label label="Legal name"><Input value={form.legalName || ''} onChange={set('legalName')} required /></Label>
          <Label label="Trade name (shown large)"><Input value={form.tradeName || ''} onChange={set('tradeName')} /></Label>
          <Label label="GSTIN"><Input value={form.gstin || ''} onChange={set('gstin')} placeholder="29XXXXX0000X1Z5" /></Label>
          <Label label="Address line 1" className="md:col-span-2"><Input value={form.addressLine1 || ''} onChange={set('addressLine1')} required /></Label>
          <Label label="Address line 2"><Input value={form.addressLine2 || ''} onChange={set('addressLine2')} /></Label>
          <Label label="City"><Input value={form.city || ''} onChange={set('city')} /></Label>
          <Label label="PIN code"><Input value={form.pincode || ''} onChange={set('pincode')} /></Label>
          <Label label="Phone"><Input value={form.phone || ''} onChange={set('phone')} /></Label>
          <Label label="Email"><Input value={form.email || ''} onChange={set('email')} /></Label>
          <Label label="Invoice prefix" hint="e.g. IA gives IA/26-27/0001"><Input value={form.invoicePrefix || ''} onChange={set('invoicePrefix')} /></Label>
          <Label label="Credit note prefix"><Input value={form.creditNotePrefix || ''} onChange={set('creditNotePrefix')} /></Label>
          <Label label="Invoice footer" className="md:col-span-3"><Input value={form.invoiceFooter || ''} onChange={set('invoiceFooter')} /></Label>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={!!form.pricesIncludeTax} onChange={set('pricesIncludeTax')} />
          Catalog prices already include GST
        </label>
        <Button type="submit">Save details</Button>
      </form>
    </Panel>
  );
}

function TaxRates() {
  const [rates, setRates] = useState([]);
  const [form, setForm] = useState({ name: '', ratePct: '' });
  const [error, setError] = useState(null);
  const load = useCallback(() => api.get('/settings/tax-rates').then(setRates).catch(setError), []);
  useEffect(() => { load(); }, [load]);
  const add = async (e) => {
    e.preventDefault();
    try { await api.post('/settings/tax-rates', { name: form.name, ratePct: Number(form.ratePct) }); setForm({ name: '', ratePct: '' }); load(); } catch (err) { setError(err); }
  };
  return (
    <Panel title="Tax rates">
      <div className="space-y-3">
        <p className="text-sm text-white/60">Set these as your accountant advises. A rate's percentage can't be edited once created; add a new rate and move items to it.</p>
        <ErrorBox error={error} />
        <DataTable rows={rates} columns={[
          { key: 'name', label: 'Name' },
          { key: 'ratePct', label: 'Rate', right: true, render: (r) => `${Number(r.ratePct)}%` },
          { key: 'active', label: '', render: (r) => (r.active ? <Badge tone="ok">In use</Badge> : <Badge>Off</Badge>) },
          { key: 'a', label: '', render: (r) => <Button variant="secondary" onClick={() => api.patch(`/settings/tax-rates/${r.id}`, { active: !r.active }).then(load).catch(setError)}>{r.active ? 'Turn off' : 'Turn on'}</Button> },
        ]} />
        <form onSubmit={add} className="flex flex-wrap gap-2 items-end">
          <Label label="Name"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="GST 18%" required /></Label>
          <Label label="Rate %"><Input type="number" min="0" max="100" step="0.01" value={form.ratePct} onChange={(e) => setForm({ ...form, ratePct: e.target.value })} required /></Label>
          <Button type="submit">Add rate</Button>
        </form>
      </div>
    </Panel>
  );
}

/** Options on the consent forms, so the services list shows everything a client can ask for. */
function useFormChoices() {
  const [choices, setChoices] = useState({ areas: {}, pmu: [] });
  useEffect(() => {
    api.get('/consents/templates').then((ts) => {
      const latest = (type) => ts.filter((t) => t.type === type && t.status === 'published').sort((a, b) => b.version - a.version)[0];
      const fieldsOf = (t) => (t?.schema?.sections || []).flatMap((x) => x.fields).flatMap((f) => (f.type === 'group' ? f.fields || [] : [f]));
      const piercing = fieldsOf(latest('piercing')).find((f) => f.id === 'piercingType');
      const areaOrder = fieldsOf(latest('piercing')).find((f) => f.id === 'piercingArea')?.options || [];
      const byArea = piercing?.optionsByField?.options || {};
      // In the form's own order (Ear, Nose, Lip and mouth…), not the order the database keeps the list in.
      const areas = Object.fromEntries([...areaOrder, ...Object.keys(byArea).filter((a) => !areaOrder.includes(a))].filter((a) => byArea[a]).map((a) => [a, byArea[a]]));
      const proc = fieldsOf(latest('pmu')).find((f) => f.id === 'procedure');
      setChoices({ areas, pmu: (proc?.options || []).filter((o) => o !== 'Other') });
    }).catch(() => {});
  }, []);
  return choices;
}

const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Every service a client can choose on the forms (tattoo, each piercing, each PMU procedure), offered or not, each
 * editable in place; plus any other services. Prices, names, SAC/HSN and GST are changed here.
 */
function Catalog() {
  const [items, setItems] = useState([]);
  const [rates, setRates] = useState([]);
  const [products, setProducts] = useState([]);
  const [show, setShow] = useState('all'); // all | offered | missing
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('piercing'); // tattoo | piercing | pmu | other
  const [openGroups, setOpenGroups] = useState({}); // group title -> open
  const [defaults, setDefaults] = useState({ sacHsn: '', taxRateId: '' });
  const [supplyFor, setSupplyFor] = useState(null);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);
  const choices = useFormChoices();
  const load = useCallback(() => {
    api.get('/catalog?includeInactive=true').then(setItems).catch(setError);
    api.get('/settings/tax-rates').then((r) => setRates(r.filter((x) => x.active))).catch(setError);
    api.get('/inventory/products').then(setProducts).catch(setError);
  }, []);
  useEffect(() => { load(); }, [load]);
  const services = items.filter((r) => r.kind === 'service');

  // Defaults for new rows: what most existing services use.
  useEffect(() => {
    if (defaults.sacHsn || !services.length) return;
    const most = (xs) => Object.entries(xs.reduce((m, x) => ({ ...m, [x]: (m[x] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    setDefaults({ sacHsn: most(services.map((x) => x.sacHsn)), taxRateId: most(services.map((x) => String(x.currentTaxRate?.id || '')).filter(Boolean)) });
  }, [services.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Groups: each form option with its service (if offered), then services not on the forms.
  const used = new Set();
  const find = (cat, name) => { const it = services.find((x) => x.category === cat && same(x.name, name)); if (it) used.add(it.id); return it; };
  const tattoo = services.filter((x) => x.category === 'tattoo');
  tattoo.forEach((x) => used.add(x.id));
  const groups = [
    { cat: 'tattoo', title: 'Tattoo', note: 'One service is enough: the price is agreed per design and typed on each bill.', rows: tattoo.length ? tattoo.map((it) => ({ key: `t${it.id}`, category: 'tattoo', name: it.name, item: it })) : [{ key: 'tattoo', category: 'tattoo', name: 'Tattoo' }] },
    ...Object.entries(choices.areas).map(([area, list]) => ({
      cat: 'piercing',
      title: area,
      rows: list.map((p) => ({ key: `p-${p}`, category: 'piercing', name: `${p} piercing`, item: find('piercing', `${p} piercing`) || find('piercing', p) })),
    })),
    ...(choices.pmu.length ? [{ cat: 'pmu', title: 'PMU procedures', rows: choices.pmu.map((p) => ({ key: `m-${p}`, category: 'pmu', name: p, item: find('pmu', p) })) }] : []),
  ];
  const others = services.filter((x) => !used.has(x.id));
  if (others.length) groups.push({ cat: 'other', title: 'Other services', rows: others.map((it) => ({ key: `o${it.id}`, category: it.category, name: it.name, item: it })) });

  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const keep = (r) => (show === 'all' ? true : show === 'offered' ? Boolean(r.item) : !r.item) && words.every((w) => r.name.toLowerCase().includes(w));
  // One category at a time (a search looks through all of them).
  const inView = groups.filter((g) => words.length > 0 || g.cat === cat);
  const allOpen = inView.length > 0 && inView.every((g) => openGroups[g.title]);
  const catCount = (c) => { const gs = groups.filter((g) => g.cat === c); return [gs.reduce((n, g) => n + g.rows.filter((r) => r.item).length, 0), gs.reduce((n, g) => n + g.rows.length, 0)]; };
  const counts = { all: groups.reduce((n, g) => n + g.rows.length, 0), offered: groups.reduce((n, g) => n + g.rows.filter((r) => r.item).length, 0) };
  const done = (msg) => { setNotice(msg); setError(null); load(); };

  return (
    <Panel title="Services you bill" actions={<span className="text-xs text-white/50">Products for sale (jewellery, aftercare) are under Stock</span>}>
      <div className="space-y-2.5">
        <ErrorBox error={error} />
        {notice && <Notice>{notice}</Notice>}
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Show">
            {[['all', `All (${counts.all})`], ['offered', `Offered (${counts.offered})`], ['missing', `Not offered yet (${counts.all - counts.offered})`]].map(([k, label]) => (
              <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)}
                className={`px-3 py-1.5 rounded-lg text-sm border ${show === k ? 'bg-white text-black border-white' : 'bg-white/5 border-white/15 hover:bg-white/15'}`}>{label}</button>
            ))}
          </div>
          <Input className="!w-56 !py-1.5" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search services" aria-label="Search services" />
          <Button variant="secondary" className="!py-1.5 !px-3 text-sm" onClick={() => setOpenGroups(allOpen ? {} : Object.fromEntries(inView.map((g) => [g.title, true])))}>{allOpen ? 'Close all' : 'Open all'}</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm text-white/60">
          <span>New services start with SAC/HSN</span>
          <Input className="!w-24 !py-1 text-sm" aria-label="SAC / HSN for new services" value={defaults.sacHsn} onChange={(e) => setDefaults({ ...defaults, sacHsn: e.target.value.replace(/\D/g, '').slice(0, 8) })} />
          <span>and</span>
          <Select className="!w-28 !py-1 text-sm" aria-label="GST for new services" value={defaults.taxRateId} onChange={(e) => setDefaults({ ...defaults, taxRateId: e.target.value })}><option value="">GST…</option>{rates.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>
        </div>

        {!words.length && (
          <div className="flex flex-wrap gap-1 border-b border-white/10" role="tablist">
            {[['tattoo', 'Tattoo'], ['piercing', 'Piercing'], ['pmu', 'PMU'], ['other', 'Other']].filter(([c]) => groups.some((g) => g.cat === c)).map(([c, label]) => {
              const [on, all] = catCount(c);
              return (
                <button key={c} type="button" role="tab" aria-selected={cat === c} onClick={() => setCat(c)}
                  className={`px-3 py-2 text-sm -mb-px border-b-2 ${cat === c ? 'border-white text-white font-semibold' : 'border-transparent text-white/60 hover:text-white'}`}>
                  {label} <span className="text-white/50 font-normal">{on}/{all}</span>
                </button>
              );
            })}
          </div>
        )}
        {inView.map((g) => {
          const rows = g.rows.filter(keep);
          if (!rows.length) return null;
          // Folded to one line unless opened (a search opens the groups it finds things in).
          const open = Boolean(openGroups[g.title]) || words.length > 0 || inView.length === 1;
          const offered = g.rows.filter((r) => r.item).length;
          return (
            <div key={g.title} className="rounded-xl border border-white/10">
              <button type="button" aria-expanded={open} onClick={() => setOpenGroups({ ...openGroups, [g.title]: !openGroups[g.title] })}
                className={`w-full px-3 py-1.5 flex flex-wrap items-baseline gap-2 text-left text-sm hover:bg-white/5 ${open ? 'border-b border-white/10' : ''}`}>
                <span className="text-white/50 w-4">{open ? '▾' : '▸'}</span>
                <span className="font-medium">{g.title}</span>
                <span className="text-white/60">{offered} of {g.rows.length} offered</span>
                {g.note && open && <span className="text-xs text-white/50">{g.note}</span>}
              </button>
              {open && <div className="divide-y divide-white/10">
                {rows.map((r) => (
                  <ServiceRow key={r.key + (r.item?.id || '')} row={r} rates={rates} defaults={defaults} onDone={done} onError={setError} onSupplies={setSupplyFor} />
                ))}
              </div>}
            </div>
          );
        })}
        {supplyFor && <Supplies item={supplyFor} products={products} onClose={() => setSupplyFor(null)} />}

        {adding
          ? <NewService rates={rates} defaults={defaults} onDone={(m) => { setAdding(false); done(m); }} onCancel={() => setAdding(false)} onError={setError} />
          : <Button variant="secondary" onClick={() => setAdding(true)}>+ Add a service that isn't listed</Button>}
      </div>
    </Panel>
  );
}

/** One service: offered (edit and save, hide/show, supplies) or not offered yet (fill in and offer). */
function ServiceRow({ row, rates, defaults, onDone, onError, onSupplies }) {
  const it = row.item;
  // Tattoo services are priced on each bill, unless one already has a set price (then it stays editable).
  const quoted = row.category === 'tattoo' && !(it && Number(it.price) > 0);
  const start = it
    ? { name: it.name, sacHsn: it.sacHsn, price: Number(it.price) || '', taxRateId: String(it.currentTaxRate?.id || '') }
    : { name: row.name, sacHsn: defaults.sacHsn, price: '', taxRateId: defaults.taxRateId };
  const [f, setF] = useState(start);
  const [busy, setBusy] = useState(false);
  // New rows follow the defaults until they're edited.
  useEffect(() => { if (!it) setF((x) => ({ ...x, sacHsn: x.sacHsn || defaults.sacHsn, taxRateId: x.taxRateId || defaults.taxRateId })); }, [defaults, it]);
  const changed = it && (f.name !== start.name || f.sacHsn !== start.sacHsn || String(f.price) !== String(start.price) || f.taxRateId !== start.taxRateId);
  const ready = f.name.trim().length >= 2 && /^\d{4,8}$/.test(f.sacHsn) && f.taxRateId && (quoted || Number(f.price) > 0);

  const save = async () => {
    setBusy(true);
    try {
      if (!it) {
        await api.post('/catalog', { kind: 'service', category: row.category, name: f.name.trim(), sacHsn: f.sacHsn, price: quoted ? 0 : Number(f.price), taxRateId: Number(f.taxRateId) });
        onDone(`${f.name.trim()} is now offered.`);
      } else {
        const patch = {};
        if (f.name !== start.name) patch.name = f.name.trim();
        if (f.sacHsn !== start.sacHsn) patch.sacHsn = f.sacHsn;
        if (!quoted && String(f.price) !== String(start.price)) patch.price = Number(f.price);
        if (Object.keys(patch).length) await api.patch(`/catalog/${it.id}`, patch);
        if (f.taxRateId !== start.taxRateId) await api.put(`/catalog/${it.id}/tax-rate`, { taxRateId: Number(f.taxRateId), effectiveFrom: todayIndia() });
        onDone(`${f.name.trim()} saved.${f.taxRateId !== start.taxRateId ? ' The new GST rate applies from today.' : ''}`);
      }
    } catch (e) { onError(e); } finally { setBusy(false); }
  };

  return (
    <div className={`px-3 py-2 grid grid-cols-12 gap-2 items-center ${it && !it.active ? 'opacity-60' : ''}`}>
      <div className="col-span-12 md:col-span-3 flex items-center gap-2">
        <Input className="!py-1.5" aria-label="Name on the bill" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        {!it && <Badge>Not offered</Badge>}
        {it && !it.active && <Badge>Hidden</Badge>}
      </div>
      <Input className="col-span-4 md:col-span-2 !py-1.5" aria-label="SAC / HSN" placeholder="SAC/HSN" value={f.sacHsn} onChange={(e) => setF({ ...f, sacHsn: e.target.value.replace(/\D/g, '').slice(0, 8) })} />
      {quoted
        ? <span className="col-span-4 md:col-span-2 text-xs text-white/60">Price on each bill</span>
        : <Input className="col-span-4 md:col-span-2 !py-1.5 text-right" type="number" min="1" aria-label="Price" placeholder="Price ₹" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />}
      <Select className="col-span-4 md:col-span-2 !py-1.5" aria-label="GST" value={f.taxRateId} onChange={(e) => setF({ ...f, taxRateId: e.target.value })}>
        <option value="">GST…</option>{rates.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
      </Select>
      <div className="col-span-12 md:col-span-3 flex flex-nowrap gap-1.5 justify-end">
        {!it && <Button className="!py-1.5 !px-3 text-sm" busy={busy} disabled={!ready || busy} onClick={save}>Offer</Button>}
        {it && changed && <Button className="!py-1.5 !px-3 text-sm" busy={busy} disabled={!ready || busy} onClick={save}>Save</Button>}
        {it && !changed && <Button variant="secondary" className="!py-1.5 !px-3 text-sm" onClick={() => onSupplies(it)}>Supplies</Button>}
        {it && !changed && (
          <Button variant="secondary" className="!py-1.5 !px-3 text-sm" onClick={() => api.patch(`/catalog/${it.id}`, { active: !it.active }).then(() => onDone(it.active ? `${it.name} hidden.` : `${it.name} offered again.`)).catch(onError)}>{it.active ? 'Hide' : 'Show'}</Button>
        )}
      </div>
    </div>
  );
}

/** A service that isn't one of the form's options (e.g. jewellery change, piercing removal). */
function NewService({ rates, defaults, onDone, onCancel, onError }) {
  const [f, setF] = useState({ category: 'piercing', name: '', sacHsn: defaults.sacHsn, price: '', taxRateId: defaults.taxRateId });
  const quoted = f.category === 'tattoo';
  const add = async (e) => {
    e.preventDefault();
    try {
      await api.post('/catalog', { kind: 'service', category: f.category, name: f.name.trim(), sacHsn: f.sacHsn, price: quoted ? 0 : Number(f.price), taxRateId: Number(f.taxRateId) });
      onDone(`${f.name.trim()} added.`);
    } catch (err) { onError(err); }
  };
  return (
    <form onSubmit={add} className="grid md:grid-cols-6 gap-3 items-end bg-black/20 rounded-lg p-3">
      <Label label="Category"><Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{[['piercing', 'Piercing'], ['tattoo', 'Tattoo'], ['pmu', 'PMU'], ['other', 'Other']].map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select></Label>
      <Label label="Name on the bill" className="md:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Jewellery change" required /></Label>
      <Label label="SAC / HSN"><Input value={f.sacHsn} onChange={(e) => setF({ ...f, sacHsn: e.target.value.replace(/\D/g, '').slice(0, 8) })} required pattern="[0-9]{4,8}" /></Label>
      {quoted
        ? <div className="text-xs text-white/60 pb-2">Price on each bill</div>
        : <Label label="Price ₹"><Input type="number" min="1" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} required /></Label>}
      <Label label="GST"><Select value={f.taxRateId} onChange={(e) => setF({ ...f, taxRateId: e.target.value })} required><option value="">Choose…</option>{rates.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></Label>
      <div className="md:col-span-6 flex gap-2">
        <Button type="submit">Add service</Button>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

function Supplies({ item, products, onClose }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    api.get(`/inventory/services/${item.id}/supplies`).then((s) => setRows(s.map((x) => ({ productId: String(x.productId), quantity: String(Number(x.quantity)) })))).catch(setError);
  }, [item.id]);
  const save = async () => {
    try {
      await api.put(`/inventory/services/${item.id}/supplies`, { supplies: rows.filter((r) => r.productId).map((r) => ({ productId: Number(r.productId), quantity: Number(r.quantity) })) });
      setSaved(true);
    } catch (e) { setError(e); }
  };
  if (!rows) return null;
  return (
    <div className="rounded-lg border border-white/15 p-3 space-y-2">
      <div className="flex justify-between items-center"><h3 className="font-semibold">Used each time: {item.name}</h3><Button variant="secondary" onClick={onClose}>Close</Button></div>
      <ErrorBox error={error} />
      {saved && <Notice>Saved. Billing this service now deducts these from stock.</Notice>}
      {rows.map((r, i) => (
        <div key={i} className="flex gap-2">
          <Select value={r.productId} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, productId: e.target.value } : x)))}>
            <option value="">Choose…</option>
            {products.filter((p) => p.category !== 'jewelry').map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
          <Input className="w-24" type="number" min="0.001" step="any" value={r.quantity} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} />
          <Button variant="secondary" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</Button>
        </div>
      ))}
      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => setRows([...rows, { productId: '', quantity: '1' }])}>Add supply</Button>
        <Button onClick={save}>Save supplies</Button>
      </div>
    </div>
  );
}

function StockItems() {
  const [suppliers, setSuppliers] = useState([]);
  const blank = { sku: '', name: '', category: 'jewelry', unit: 'pcs', trackLots: false, reorderPoint: '', reorderQty: '', supplierId: '' };
  const [form, setForm] = useState(blank);
  const [supplier, setSupplier] = useState('');
  const [leadTime, setLeadTime] = useState('7');
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const load = useCallback(() => api.get('/inventory/suppliers').then(setSuppliers).catch(setError), []);
  useEffect(() => { load(); }, [load]);
  const add = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/inventory/products', {
        sku: form.sku.toUpperCase(), name: form.name, category: form.category, unit: form.unit, trackLots: form.trackLots,
        ...(form.reorderPoint ? { reorderPoint: Number(form.reorderPoint) } : {}),
        ...(form.reorderQty ? { reorderQty: Number(form.reorderQty) } : {}),
        ...(form.supplierId ? { supplierId: Number(form.supplierId) } : {}),
      });
      setNotice(`${form.name} added. Record a delivery in Inventory to give it stock.`);
      setForm(blank);
    } catch (err) { setError(err); }
  };
  const addSupplier = async (e) => {
    e.preventDefault();
    try { await api.post('/inventory/suppliers', { name: supplier, leadTimeDays: Number(leadTime) || 7 }); setSupplier(''); setLeadTime('7'); load(); } catch (err) { setError(err); }
  };
  return (
    <Panel title="Stock items and suppliers">
      <div className="space-y-3">
        <ErrorBox error={error} />
        {notice && <Notice>{notice}</Notice>}
        <form onSubmit={add} className="grid md:grid-cols-4 gap-3 items-end">
          <Label label="SKU" hint="Capitals, digits, dashes"><Input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} required /></Label>
          <Label label="Name" className="md:col-span-2"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Label>
          <Label label="Type"><Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value, trackLots: ['needle', 'ink', 'pmu_pigment'].includes(e.target.value) })}>
            <option value="jewelry">Jewelry</option><option value="needle">Needle</option><option value="ink">Ink</option><option value="pmu_pigment">PMU pigment</option><option value="consumable">Consumable</option><option value="aftercare">Aftercare</option>
          </Select></Label>
          <Label label="Reorder when available is at"><Input type="number" min="0" value={form.reorderPoint} onChange={(e) => setForm({ ...form, reorderPoint: e.target.value })} /></Label>
          <Label label="Reorder quantity"><Input type="number" min="0" value={form.reorderQty} onChange={(e) => setForm({ ...form, reorderQty: e.target.value })} /></Label>
          <Label label="Supplier"><Select value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })}><option value="">None</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.trackLots} onChange={(e) => setForm({ ...form, trackLots: e.target.checked })} /> Track lot and expiry</label>
          <Button type="submit">Add stock item</Button>
        </form>
        <form onSubmit={addSupplier} className="flex gap-2 items-end">
          <Label label="New supplier"><Input value={supplier} onChange={(e) => setSupplier(e.target.value)} required /></Label>
          <Label label="Delivery takes (days)"><Input className="!w-24" type="number" min="1" max="90" value={leadTime} onChange={(e) => setLeadTime(e.target.value)} /></Label>
          <Button type="submit" variant="secondary">Add supplier</Button>
        </form>
      </div>
    </Panel>
  );
}

/**
 * One PIN for the studio: artists enter it on the tablet to approve a client's health answers before they sign.
 * Shown only as set / not set.
 */
function StudioTabletPin() {
  const [state, setState] = useState(null);
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [msg, setMsg] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { api.get('/consents/tablet-pin').then(setState).catch(setError); }, []);
  const save = async () => {
    setError(null);
    try { setState(await api.put('/consents/tablet-pin', { pin })); setPin(''); setOpen(false); setMsg('Saved. Tell your artists the new PIN.'); } catch (e) { setError(e); }
  };
  const remove = async () => {
    if (!window.confirm('Remove the tablet PIN? Health checks will then wait in Forms instead of being approved on the tablet.')) return;
    try { setState(await api.del('/consents/tablet-pin')); setMsg('Removed.'); } catch (e) { setError(e); }
  };
  return (
    <Panel title="Studio tablet PIN">
      <div className="space-y-3">
        <p className="text-sm text-white/70">
          When a client's health answers need checking (medication, allergies, under 18…), the studio tablet asks for an artist before
          the client signs. The artist enters this PIN to approve. Share it with your artists only.
        </p>
        <ErrorBox error={error} />
        {state && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            {state.set ? <Badge tone="ok">PIN set</Badge> : <Badge tone="warn">Not set: health checks wait in Forms</Badge>}
            {msg && <span className="text-white/70">{msg}</span>}
          </div>
        )}
        {open ? (
          <div className="flex flex-wrap items-end gap-2">
            <Label label="New 4-digit PIN"><Input type="password" inputMode="numeric" autoComplete="new-password" maxLength={4} className="!w-28 tracking-widest" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} autoFocus /></Label>
            <Button disabled={pin.length !== 4} onClick={save}>Save PIN</Button>
            <Button variant="secondary" onClick={() => { setOpen(false); setPin(''); }}>Cancel</Button>
          </div>
        ) : state && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => { setOpen(true); setMsg(null); }}>{state.set ? 'Change PIN' : 'Set PIN'}</Button>
            {state.set && <Button variant="secondary" onClick={remove}>Remove</Button>}
          </div>
        )}
      </div>
    </Panel>
  );
}

function Tablets() {
  const [devices, setDevices] = useState([]);
  const [name, setName] = useState('');
  const [created, setCreated] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => api.get('/consents/kiosks').then(setDevices).catch(setError), []);
  useEffect(() => { load(); }, [load]);
  const add = async (e) => {
    e.preventDefault();
    try { setCreated(await api.post('/consents/kiosks', { name })); setName(''); load(); } catch (err) { setError(err); }
  };
  return (
    <Panel title="Studio tablets">
      <div className="space-y-3">
        <p className="text-sm text-white/60">Register a tablet, then open <span className="font-mono">/kiosk</span> on it and paste the code. Clients sign there without anyone logging in.</p>
        <ErrorBox error={error} />
        {created && (
          <div className="space-y-2">
            <Notice>Code for "{created.name}". It is shown only this once.</Notice>
            <CopyField value={created.token} />
          </div>
        )}
        <DataTable rows={devices} empty="No tablets registered." columns={[
          { key: 'name', label: 'Tablet' },
          { key: 'lastSeenAt', label: 'Last used', render: (r) => (r.lastSeenAt ? new Date(r.lastSeenAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Never') },
          { key: 'active', label: '', render: (r) => (r.active ? <Badge tone="ok">Active</Badge> : <Badge>Turned off</Badge>) },
          { key: 'a', label: '', render: (r) => r.active && <Button variant="secondary" onClick={() => api.post(`/consents/kiosks/${r.id}/deactivate`).then(load).catch(setError)}>Turn off</Button> },
        ]} />
        <form onSubmit={add} className="flex gap-2 items-end">
          <Label label="Tablet name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Front desk iPad" required /></Label>
          <Button type="submit">Register tablet</Button>
        </form>
      </div>
    </Panel>
  );
}

function LoyaltyRules() {
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => { api.get('/loyalty/settings').then(setForm).catch(setError); }, []);
  if (!form) return <ErrorBox error={error} />;
  const num = (k) => (e) => { setSaved(false); setForm({ ...form, [k]: e.target.value }); };
  const save = async (e) => {
    e.preventDefault();
    setError(null);
    const ints = ['pointsPer100', 'firstVisitBonus', 'newCategoryBonus', 'referralBonus', 'referralMinBill', 'referralYearlyCap', 'redeemMinPoints', 'redeemMaxPctOfBill', 'pendingDays', 'expiryMonths'];
    try {
      setForm(await api.put('/loyalty/settings', {
        enabled: form.enabled,
        ...Object.fromEntries(ints.map((k) => [k, Number(form[k])])),
        birthdayMultiplier: Number(form.birthdayMultiplier),
        tiers: form.tiers.map((t) => ({ ...t, minSpend: Number(t.minSpend), multiplier: Number(t.multiplier) })),
      }));
      setSaved(true);
    } catch (err) { setError(err); }
  };
  const field = (k, label, hint) => <Label label={label} hint={hint}><Input type="number" min="0" step="any" value={form[k]} onChange={num(k)} /></Label>;
  return (
    <Panel title="Loyalty rules">
      <form onSubmit={save} className="space-y-4">
        <ErrorBox error={error} />
        {saved && <Notice>Saved. New rules apply to bills from now on.</Notice>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} /> Loyalty points switched on</label>
        <div className="grid md:grid-cols-4 gap-3">
          {field('pointsPer100', 'Points per ₹100 (before tax)', '5 = about 5% back')}
          {field('birthdayMultiplier', 'Birthday month multiplier')}
          {field('pendingDays', 'Days before points can be used', 'Covers the refund window')}
          {field('expiryMonths', 'Points expire after (months)')}
          {field('firstVisitBonus', 'First visit bonus')}
          {field('newCategoryBonus', 'Bonus for trying a new service')}
          {field('referralBonus', 'Referral bonus (each person)')}
          {field('referralMinBill', 'Referral needs a first bill of ₹')}
          {field('referralYearlyCap', 'Referral rewards per person per year')}
          {field('redeemMinPoints', 'Minimum points per use')}
          {field('redeemMaxPctOfBill', 'Max % of a bill (before tax) paid with points')}
        </div>
        <div>
          <h3 className="font-semibold mb-2">Tiers (based on the last 12 months of spend before tax)</h3>
          <div className="space-y-2">
            {form.tiers.map((t, i) => (
              <div key={t.key} className="grid grid-cols-3 gap-2 max-w-xl">
                <Input value={t.name} onChange={(e) => setForm({ ...form, tiers: form.tiers.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
                <Input type="number" min="0" disabled={i === 0} value={t.minSpend} onChange={(e) => setForm({ ...form, tiers: form.tiers.map((x, j) => (j === i ? { ...x, minSpend: e.target.value } : x)) })} aria-label={`${t.name} starts at`} />
                <Input type="number" min="1" step="0.05" value={t.multiplier} onChange={(e) => setForm({ ...form, tiers: form.tiers.map((x, j) => (j === i ? { ...x, multiplier: e.target.value } : x)) })} aria-label={`${t.name} multiplier`} />
              </div>
            ))}
            <p className="text-xs text-white/50">Name · spend from ₹ · points multiplier. Moving up happens straight away; moving down only at the yearly review, one tier at a time.</p>
          </div>
        </div>
        <Button type="submit">Save loyalty rules</Button>
      </form>
    </Panel>
  );
}

function WhatsAppSettings() {
  const [form, setForm] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    api.get('/messaging/settings').then(setForm).catch(setError);
    api.get('/messaging/templates').then(setTemplates).catch(() => setTemplates([]));
  }, []);
  if (!form) return <ErrorBox error={error} />;
  const toggle = (k) => (e) => { setSaved(false); setForm({ ...form, [k]: e.target.checked }); };
  const save = async (e) => {
    e.preventDefault();
    setError(null);
    const bools = ['invoiceReceipt', 'aftercare', 'healingCheckIn', 'reviewRequest', 'pmuTouchUp', 'piercingDownsize', 'pointsExpiring'];
    const ints = ['healingCheckInDays', 'reviewRequestDays', 'pmuTouchUpDays', 'piercingDownsizeDays', 'quietStartHour', 'quietEndHour'];
    try {
      await api.put('/messaging/settings', {
        ...Object.fromEntries(bools.map((k) => [k, !!form[k]])),
        ...Object.fromEntries(ints.map((k) => [k, Number(form[k])])),
        ...(form.reviewLink ? { reviewLink: form.reviewLink } : {}),
      });
      setSaved(true);
    } catch (err) { setError(err); }
  };
  const row = (k, label, daysKey) => (
    <div className="flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-2 text-sm min-w-[260px]"><input type="checkbox" checked={!!form[k]} onChange={toggle(k)} /> {label}</label>
      {daysKey && <span className="flex items-center gap-2 text-sm text-white/70">after <Input className="w-20" type="number" min="1" value={form[daysKey]} onChange={(e) => setForm({ ...form, [daysKey]: e.target.value })} /> days</span>}
    </div>
  );
  return (
    <Panel title="Automatic WhatsApp messages">
      <form onSubmit={save} className="space-y-3">
        {form.testMode && (
          <div className="rounded-lg border border-amber-300/40 bg-amber-400/10 text-amber-100 px-4 py-3 text-sm">
            Test mode: WhatsApp is not connected yet, so messages are recorded but not sent. Add the Meta keys on the server to go live.
          </div>
        )}
        <ErrorBox error={error} />
        {saved && <Notice>Saved.</Notice>}
        {row('invoiceReceipt', 'Invoice and points after billing')}
        {row('aftercare', 'Aftercare guide after the session')}
        {row('healingCheckIn', 'Healing check-in', 'healingCheckInDays')}
        {row('reviewRequest', 'Google review request', 'reviewRequestDays')}
        <Label label="Google review link" className="max-w-xl"><Input value={form.reviewLink || ''} onChange={(e) => setForm({ ...form, reviewLink: e.target.value })} placeholder="https://g.page/r/…/review" /></Label>
        {row('pmuTouchUp', 'PMU touch-up reminder', 'pmuTouchUpDays')}
        {row('piercingDownsize', 'Piercing downsize reminder', 'piercingDownsizeDays')}
        {row('pointsExpiring', 'Points expiring reminder (30 days before)')}
        <div className="flex flex-wrap items-center gap-2 text-sm text-white/70">
          No reminders between <Input className="w-20" type="number" min="0" max="23" value={form.quietStartHour} onChange={(e) => setForm({ ...form, quietStartHour: e.target.value })} />:00 and
          <Input className="w-20" type="number" min="0" max="23" value={form.quietEndHour} onChange={(e) => setForm({ ...form, quietEndHour: e.target.value })} />:00 (receipts and aftercare still go out)
        </div>
        <Button type="submit">Save message settings</Button>
        {templates.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-white/80">Templates to create in Meta WhatsApp Manager ({templates.length})</summary>
            <ul className="mt-2 space-y-2">
              {templates.map((t) => (
                <li key={t.name} className="bg-black/30 rounded-lg p-3">
                  <div className="font-mono text-xs">{t.name} · {t.language} · {t.category}{t.header ? ' · document header' : ''}</div>
                  <div className="text-white/80 mt-1">{t.text}</div>
                </li>
              ))}
            </ul>
          </details>
        )}
      </form>
    </Panel>
  );
}

function AssistantSettings() {
  const [s, setS] = useState(null);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => { api.get('/concierge/settings').then(setS).catch(setError); }, []);
  if (!s) return <ErrorBox error={error} />;
  const save = async (e) => {
    e.preventDefault();
    try {
      setS(await api.put('/concierge/settings', { webEnabled: s.webEnabled, whatsappEnabled: s.whatsappEnabled, assistantName: s.assistantName, knowledge: s.knowledge, dailyTurnLimit: Number(s.dailyTurnLimit), model: s.model }));
      setSaved(true);
    } catch (err) { setError(err); }
  };
  return (
    <Panel title="Chat assistant">
      <form onSubmit={save} className="space-y-3">
        <ErrorBox error={error} />
        {saved && <Notice>Saved. The assistant uses these from its next reply.</Notice>}
        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.webEnabled} onChange={(e) => setS({ ...s, webEnabled: e.target.checked })} /> Answer website chats</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.whatsappEnabled} onChange={(e) => setS({ ...s, whatsappEnabled: e.target.checked })} /> Answer WhatsApp messages</label>
        </div>
        <div className="grid md:grid-cols-3 gap-3">
          <Label label="Assistant name"><Input value={s.assistantName} onChange={(e) => setS({ ...s, assistantName: e.target.value })} /></Label>
          <Label label="Most replies per day" hint="A safety cap; beyond it chats go to the team"><Input type="number" min="0" value={s.dailyTurnLimit} onChange={(e) => setS({ ...s, dailyTurnLimit: e.target.value })} /></Label>
          <Label label="AI model" hint="Applies to new chats. All three passed the studio's test chats.">
            <Select value={s.model} onChange={(e) => setS({ ...s, model: e.target.value })}>
              <option value="claude-haiku-5-5">Haiku 5.5: lowest cost (about ₹0.03 per chat)</option>
              <option value="claude-sonnet-5-5">Sonnet 5.5: warmer, fuller replies (about ₹0.35 per chat)</option>
              <option value="claude-opus-5-5">Opus 5.5: most capable (about ₹0.85 per chat)</option>
            </Select>
          </Label>
        </div>
        <Label label="What the assistant should know" hint="Policies, FAQs, parking, age rules, jewelry brands, healing times. Services, prices, hours and the address are added automatically.">
          <Textarea rows={10} value={s.knowledge} onChange={(e) => setS({ ...s, knowledge: e.target.value })} placeholder={'e.g.\nParking: pay-and-park on 12th Main.\nWe use ASTM F136 implant-grade titanium for all initial piercings.\nTouch-ups for tattoos are free within 3 months.'} />
        </Label>
        <Button type="submit">Save assistant settings</Button>
      </form>
    </Panel>
  );
}

function SummarySettings() {
  const [s, setS] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  useEffect(() => { api.get('/agents/digest/settings').then(setS).catch(setError); }, []);
  if (!s) return <ErrorBox error={error} />;
  const save = async (e) => {
    e.preventDefault();
    try {
      setS(await api.put('/agents/digest/settings', { enabled: s.enabled, sendHour: Number(s.sendHour), aiHighlights: s.aiHighlights, ...(s.phone ? { phone: s.phone } : {}) }));
      setNotice('Saved.');
    } catch (err) { setError(err); }
  };
  const sendNow = async () => {
    try { await api.post('/agents/digest/send-now'); setNotice(s.phone ? 'Summary sent to WhatsApp.' : 'Summary updated. Add your number to get it on WhatsApp.'); } catch (err) { setError(err); }
  };
  return (
    <Panel title="Morning summary">
      <form onSubmit={save} className="space-y-3">
        <ErrorBox error={error} />
        {notice && <Notice>{notice}</Notice>}
        <p className="text-sm text-white/60">Every morning: yesterday's takings, today's appointments, and what needs you (unconfirmed bookings, chats, consent reviews, orders to approve, expiring stock, payroll). It also appears at the top of the Dashboard.</p>
        <div className="flex flex-wrap gap-4 items-end">
          <label className="flex items-center gap-2 text-sm pb-2"><input type="checkbox" checked={s.enabled} onChange={(e) => setS({ ...s, enabled: e.target.checked })} /> Send it</label>
          <Label label="Your WhatsApp number"><PhoneInput className="w-80" value={s.phone || ''} onChange={(v) => setS({ ...s, phone: v })} /></Label>
          <Label label="At (India time)"><Select className="!w-28" value={s.sendHour} onChange={(e) => setS({ ...s, sendHour: e.target.value })}>{[6, 7, 8, 9, 10, 11].map((h) => <option key={h} value={h}>{h}:00 am</option>)}</Select></Label>
          <label className="flex items-center gap-2 text-sm pb-2"><input type="checkbox" checked={s.aiHighlights} onChange={(e) => setS({ ...s, aiHighlights: e.target.checked })} /> Add a short AI-written note</label>
        </div>
        <div className="flex gap-2"><Button type="submit">Save</Button><Button variant="secondary" onClick={sendNow}>Send today's summary now</Button></div>
      </form>
    </Panel>
  );
}

function FollowUpSettings() {
  const [s, setS] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  useEffect(() => { api.get('/retention/settings').then(setS).catch(setError); }, []);
  if (!s) return <ErrorBox error={error} />;
  const save = async (e) => {
    e.preventDefault();
    try {
      const { enabled, autoSend, lapsedDays, pmuRefreshMonths, birthday, birthdayAuto, birthdayDaysBefore, birthdayOffer, callList, minGapDays } = s;
      setS(await api.put('/retention/settings', { enabled, autoSend, birthday, birthdayAuto, birthdayDaysBefore: Number(birthdayDaysBefore), birthdayOffer: (birthdayOffer || '').trim() || null, callList, lapsedDays: Number(lapsedDays), pmuRefreshMonths: Number(pmuRefreshMonths), minGapDays: Number(minGapDays) }));
      setNotice('Saved.');
    } catch (err) { setError(err); }
  };
  const check = (key, label) => (
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!s[key]} onChange={(e) => setS({ ...s, [key]: e.target.checked })} /> {label}</label>
  );
  return (
    <Panel title="Client follow-ups">
      <form onSubmit={save} className="space-y-3">
        <ErrorBox error={error} />
        {notice && <Notice>{notice}</Notice>}
        <p className="text-sm text-white/60">Every morning the Follow-ups tab lists clients worth getting back in touch with. Offer messages only go to clients who agreed to WhatsApp messages; everyone else is listed as a call.</p>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {check('enabled', 'Check every morning')}
          {check('birthday', 'Birthday wishes')}
          {s.birthday && check('birthdayAuto', 'Send birthday wishes automatically (WhatsApp)')}
          {check('callList', 'Suggest calls')}
          {check('autoSend', 'Send messages without asking me')}
        </div>
        <div className="flex flex-wrap gap-4">
          <Label label="Not seen for (days)"><Input className="!w-28" type="number" min="60" max="720" value={s.lapsedDays} onChange={(e) => setS({ ...s, lapsedDays: e.target.value })} /></Label>
          <Label label="PMU refresh after (months)"><Input className="!w-28" type="number" min="6" max="24" value={s.pmuRefreshMonths} onChange={(e) => setS({ ...s, pmuRefreshMonths: e.target.value })} /></Label>
          <Label label="Days between offers to one client"><Input className="!w-28" type="number" min="7" max="180" value={s.minGapDays} onChange={(e) => setS({ ...s, minGapDays: e.target.value })} /></Label>
        </div>
        {s.birthday && s.birthdayAuto && (
          <div className="rounded-xl border border-white/10 p-3 space-y-3">
            <h3 className="font-semibold text-sm">Birthday message</h3>
            <div className="flex flex-wrap gap-4 items-end">
              <Label label="When to send">
                <Select className="!w-56" value={s.birthdayDaysBefore ?? 0} onChange={(e) => setS({ ...s, birthdayDaysBefore: e.target.value })}>
                  <option value={0}>On the birthday</option>
                  {[1, 2, 3, 5, 7, 10, 14, 21, 30].map((d) => <option key={d} value={d}>{d} day{d === 1 ? '' : 's'} before</option>)}
                </Select>
              </Label>
              <Label label="Birthday offer (optional)" className="flex-1 min-w-[16rem]" hint="Shown in the message. Apply the discount in Billing when they come in. Leave empty to mention the loyalty points bonus instead.">
                <Input value={s.birthdayOffer || ''} maxLength={200} onChange={(e) => setS({ ...s, birthdayOffer: e.target.value.replace(/[\r\n]/g, ' ') })} placeholder="e.g. Enjoy 15% off any visit in your birthday month." />
              </Label>
            </div>
            <p className="text-sm rounded-lg bg-white/5 px-3 py-2">
              <span className="text-white/50 text-xs block">Preview</span>
              {Number(s.birthdayDaysBefore) > 0 ? 'Hi Asha, your birthday is coming up! ' : 'Happy birthday Asha from all of us at Ink Atelier! '}
              {(s.birthdayOffer || '').trim() || 'Visits in your birthday month earn bonus points.'} Reply here if you would like to book.
            </p>
          </div>
        )}
        <Button type="submit">Save</Button>
      </form>
    </Panel>
  );
}

