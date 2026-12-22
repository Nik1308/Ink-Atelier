import React, { useCallback, useEffect, useState } from 'react';
import { api, todayIndia, uploadFile } from '../api';
import { API_BASE_URL } from '../../../shared/api/endpoints';
import { getAuthToken } from '../../../shared/utils/auth';
import { Badge, Button, CopyField, DataTable, Drawer, ErrorBox, Input, Label, Notice, Panel, SectionTabs, Select, Textarea } from '../components/ui';
import PhoneInput from '../components/PhoneInput';
import { MonthPicker } from '../components/DatePicker';
import { PALETTES, useAdminTheme } from '../theme';

/** Owner-only setup: studio details on invoices, tax rates, catalog, stock items, supplies per service, tablets. */
/** Settings, one page at a time: pick a page on the left (a drop-down on phones). */
const SETTINGS = [
  { group: 'Studio', pages: [
    { key: 'studio', label: 'Studio details', hint: 'Name, address, GSTIN, invoice numbers', render: () => <StudioDetails /> },
    { key: 'tax', label: 'Tax rates', hint: 'GST rates used on bills', render: () => <TaxRates /> },
    { key: 'services', label: 'Services you bill', tab: 'Services', hint: 'Tattoo, piercings, PMU and prices', render: () => <Catalog /> },
    { key: 'costs', label: 'Paid services', hint: 'What the system pays for, and this month\'s costs', render: () => <PaidServices /> },
  ] },
  { group: 'Tablets', pages: [
    { key: 'tablets', label: 'Studio tablets', tab: 'Tablets', hint: 'Consent-form tablets and the artist PIN', render: () => <div className="space-y-6"><Tablets /><StudioTabletPin /></div> },
  ] },
  { group: 'Clients', pages: [
    { key: 'loyalty', label: 'Loyalty points', tab: 'Loyalty', hint: 'Earning, value, bonuses, tiers', render: () => <LoyaltyRules /> },
    { key: 'followups', label: 'Follow-ups', hint: 'Win-back, PMU refresh, calls', render: () => <FollowUpSettings /> },
  ] },
  { group: 'Look', pages: [
    { key: 'appearance', label: 'Appearance', hint: 'Light or dark, and the colour palette', render: () => <Appearance /> },
  ] },
  { group: 'Messages', pages: [
    { key: 'whatsapp', label: 'WhatsApp messages', tab: 'WhatsApp', hint: 'Everything sent automatically, and when', render: () => <WhatsAppSettings /> },
    { key: 'assistant', label: 'Chat assistant', hint: 'What the website assistant knows', render: () => <AssistantSettings /> },
  ] },
];
const ALL_PAGES = SETTINGS.flatMap((g) => g.pages);
const STORE = 'ia.settings.page';

export default function StudioSettingsTab() {
  const [page, setPage] = useState(() => { try { return localStorage.getItem(STORE) || 'studio'; } catch { return 'studio'; } });
  const current = ALL_PAGES.find((x) => x.key === page) || ALL_PAGES[0];
  const pick = (k) => { setPage(k); try { localStorage.setItem(STORE, k); } catch { /* private mode */ } };
  return (
    <div className="space-y-4">
      <SectionTabs label="Settings" value={current.key} onChange={pick} items={ALL_PAGES.map((x) => [x.key, x.tab || x.label])} />
      {current.render()}
    </div>
  );
}

/** Light, dark or the device's setting, and a colour palette for the glass. Saved in this browser (each person and device chooses). */
function Appearance() {
  const { pref, setPref, palette, setPalette } = useAdminTheme();
  return (
    <Panel title="Appearance">
      <div className="space-y-6">
        <div>
          <h3 className="mb-2">Light or dark</h3>
          <nav className="ia-segmented flex gap-1 w-fit" aria-label="Light or dark">
            {[['light', 'Light'], ['dark', 'Dark'], ['system', 'Match the device']].map(([k, l]) => (
              <button key={k} type="button" aria-pressed={pref === k} onClick={() => setPref(k)}
                className={`px-4 py-1.5 text-sm font-medium ${pref === k ? 'ia-on' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}>{l}</button>
            ))}
          </nav>
        </div>
        <div>
          <h3 className="mb-1">Colour palette</h3>
          <p className="text-sm text-white/55 mb-3">Tints the background, the glass, the sidebar and the charts. Saved in this browser: each person and device can choose their own.</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {PALETTES.map((p) => {
              const on = palette === p.key;
              return (
                <button key={p.key} type="button" aria-pressed={on} onClick={() => setPalette(p.key)}
                  className={`ia-tile text-left p-4 transition ${on ? 'ring-2 ring-white/70' : 'hover:bg-white/5'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{p.name}</span>
                    {on && <Badge tone="ok">In use</Badge>}
                  </div>
                  <div className="text-xs text-white/50 mt-0.5">{p.mood}</div>
                  <div className="flex mt-3 rounded-full overflow-hidden h-6 border border-white/10" aria-hidden="true">
                    {p.shades.map((c) => <span key={c} className="flex-1" style={{ background: c }} />)}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Panel>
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
    // Map location: "12.9716, 77.6411" as copied from Google Maps (right-click the pin).
    const pin = String(form.mapPin ?? (form.latitude != null ? `${form.latitude}, ${form.longitude}` : '')).trim();
    if (!pin) { body.latitude = null; body.longitude = null; } else {
      const m = pin.match(/^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/);
      if (!m) { setError(new Error('Map location: paste it as "12.9716, 77.6411" (in Google Maps, right-click the studio and click the numbers)')); return; }
      body.latitude = Number(m[1]); body.longitude = Number(m[2]);
    }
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
          <Label label="Map location" hint="For ads shown to people near the studio. In Google Maps, right-click the studio and click the numbers to copy them.">
            <Input value={form.mapPin ?? (form.latitude != null ? `${Number(form.latitude)}, ${Number(form.longitude)}` : '')} onChange={set('mapPin')} placeholder="12.9716, 77.6411" />
          </Label>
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
      <StudioImages studio={form} onChanged={(s) => setForm({ ...form, logoKey: s.logoKey, sealKey: s.sealKey })} />
    </Panel>
  );
}

/**
 * The studio logo (website, admin, top of invoices) and seal (stamped above "Authorised signatory" on invoices).
 * PNG or JPG: what invoice PDFs can hold. A transparent PNG looks best.
 */
function StudioImages({ studio, onChanged }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [sealUrl, setSealUrl] = useState(null);
  useEffect(() => {
    if (!studio.sealKey) { setSealUrl(null); return undefined; }
    let url;
    fetch(`${API_BASE_URL}/settings/studio/seal`, { headers: { Authorization: `Bearer ${getAuthToken()}` } })
      .then((r) => (r.ok ? r.blob() : null)).then((b) => { if (b) { url = URL.createObjectURL(b); setSealUrl(url); } }).catch(() => {});
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [studio.sealKey]);
  const logoUrl = studio.logoKey ? `${API_BASE_URL}/public/logo?v=${encodeURIComponent(studio.logoKey.split('/').pop())}` : null;
  const pick = (kind) => async (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    if (!['image/png', 'image/jpeg'].includes(f.type)) { setError(new Error('Choose a PNG or JPG picture')); return; }
    if (f.size > 5 * 1024 * 1024) { setError(new Error('The picture is too big (5 MB at most)')); return; }
    setBusy(kind); setError(null);
    try { onChanged(await uploadFile(`/settings/studio/${kind}`, f)); window.dispatchEvent(new Event('ia:logo')); } catch (err) { setError(err); } finally { setBusy(null); }
  };
  const remove = async (kind) => {
    if (!window.confirm(`Remove the studio ${kind}?`)) return;
    setBusy(kind); setError(null);
    try { onChanged(await api.del(`/settings/studio/${kind}`)); window.dispatchEvent(new Event('ia:logo')); } catch (err) { setError(err); } finally { setBusy(null); }
  };
  const box = (kind, title, hint, url) => (
    <div className="rounded-xl border border-white/10 p-4 flex items-center gap-4">
      <div className="h-20 w-20 shrink-0 rounded-lg bg-white flex items-center justify-center overflow-hidden">
        {url ? <img src={url} alt={title} className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-black/40">None</span>}
      </div>
      <div className="min-w-0 space-y-2">
        <h3>{title}</h3>
        <p className="text-xs text-white/50">{hint}</p>
        <div className="flex flex-wrap gap-2">
          <label className={`inline-flex items-center justify-center h-7 min-w-[4.5rem] px-3 text-xs rounded-md font-semibold cursor-pointer bg-white/10 text-white border border-white/20 hover:bg-white/20 ${busy === kind ? 'opacity-50 pointer-events-none' : ''}`}>
            {busy === kind ? 'Working…' : url ? 'Replace' : 'Upload'}
            <input type="file" accept="image/png,image/jpeg" className="hidden" onChange={pick(kind)} />
          </label>
          {url && <Button size="sm" variant="tertiary" onClick={() => remove(kind)}>Remove</Button>}
        </div>
      </div>
    </div>
  );
  return (
    <div className="mt-6 space-y-3 border-t border-white/10 pt-5">
      <h3>Logo and seal</h3>
      <ErrorBox error={error} />
      <div className="grid md:grid-cols-2 gap-3">
        {box('logo', 'Studio logo', 'On the website, in the admin and at the top of invoices. PNG or JPG, square works best.', logoUrl)}
        {box('seal', 'Studio seal', 'Stamped above "Authorised signatory" on invoices and credit notes. A PNG with a transparent background looks best.', sealUrl)}
      </div>
      <p className="text-xs text-white/45">Invoices issued from now on use them; past invoices keep how they were printed.</p>
    </div>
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
          { key: 'a', label: '', render: (r) => <Button size="sm" variant="secondary" onClick={() => api.patch(`/settings/tax-rates/${r.id}`, { active: !r.active }).then(load).catch(setError)}>{r.active ? 'Turn off' : 'Turn on'}</Button> },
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
  const [area, setArea] = useState(null); // piercing area shown on the right
  const [showDefaults, setShowDefaults] = useState(false);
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
  const CATS = [['tattoo', 'Tattoo'], ['piercing', 'Piercing'], ['pmu', 'PMU'], ['other', 'Other']].filter(([c]) => groups.some((g) => g.cat === c));
  const catGroups = groups.filter((g) => g.cat === cat);
  const offeredIn = (gs) => gs.reduce((n, g) => n + g.rows.filter((r) => r.item).length, 0);
  const totalIn = (gs) => gs.reduce((n, g) => n + g.rows.length, 0);
  // A search looks through every category; otherwise one category, and for piercing one area at a time.
  const searching = words.length > 0;
  const many = !searching && catGroups.length > 1;
  const current = many ? (catGroups.find((g) => g.title === area) || catGroups[0]) : null;
  const shown = searching ? groups : many ? [current] : catGroups;
  const done = (msg) => { setNotice(msg); setError(null); load(); };

  const table = (g) => {
    const rows = g.rows.filter(keep);
    return (
      <div key={g.title} className="rounded-xl border border-white/10 overflow-hidden">
        {(searching || !many) && (
          <div className="px-4 py-2 border-b border-white/10 flex flex-wrap items-baseline gap-2">
            <span className="font-medium">{g.title}</span>
            <span className="text-xs text-white/50">{g.rows.filter((r) => r.item).length} of {g.rows.length} offered</span>
            {g.note && <span className="text-xs text-white/50 w-full">{g.note}</span>}
          </div>
        )}
        <div className="hidden md:flex gap-2 px-3 py-1.5 text-xs text-white/45 border-b border-white/10">
          <span className="flex-1">Service (name on the bill)</span><span className="w-28 text-right pr-1">Price ₹</span><span className="w-24">GST %</span>
        </div>
        {rows.length
          ? <div className="divide-y divide-white/10">{rows.map((r) => <ServiceRow key={r.key + (r.item?.id || '')} row={r} rates={rates} defaults={defaults} onDone={done} onError={setError} onSupplies={setSupplyFor} />)}</div>
          : <p className="px-4 py-3 text-sm text-white/50">Nothing here{show !== 'all' ? ' with this filter' : ''}.</p>}
      </div>
    );
  };

  return (
    <Panel title="Services you bill" actions={!adding && <Button size="sm" onClick={() => setAdding(true)}>+ Add a service</Button>}>
      <div className="space-y-4">
        <ErrorBox error={error} />
        {notice && <Notice>{notice}</Notice>}
        {adding && <NewService rates={rates} defaults={defaults} onDone={(m) => { setAdding(false); done(m); }} onCancel={() => setAdding(false)} onError={setError} />}

        {/* Category tabs, then one toolbar */}
        <div className="flex flex-wrap gap-1 border-b border-white/10" role="tablist">
          {CATS.map(([c, label]) => {
            const gs = groups.filter((g) => g.cat === c);
            return (
              <button key={c} type="button" role="tab" aria-selected={!searching && cat === c} onClick={() => { setCat(c); setQuery(''); }}
                className={`px-3 py-2 text-sm -mb-px border-b-2 ${!searching && cat === c ? 'border-white text-white font-semibold' : 'border-transparent text-white/60 hover:text-white'}`}>
                {label} <span className="text-xs font-normal text-white/45">{offeredIn(gs)}/{totalIn(gs)}</span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input className="flex-1 min-w-[12rem]" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search all services…" aria-label="Search services" />
          <Select className="!w-44" value={show} onChange={(e) => setShow(e.target.value)} aria-label="Show">
            <option value="all">All</option><option value="offered">Offered</option><option value="missing">Not offered yet</option>
          </Select>
          <Button variant="secondary" aria-expanded={showDefaults} onClick={() => setShowDefaults(!showDefaults)}>Defaults</Button>
        </div>
        {showDefaults && (
          <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 flex flex-wrap items-center gap-3 text-sm">
            <span className="text-white/70">New services start with</span>
            <Label label="SAC/HSN"><Input className="!w-28" aria-label="SAC / HSN for new services" value={defaults.sacHsn} onChange={(e) => setDefaults({ ...defaults, sacHsn: e.target.value.replace(/\D/g, '').slice(0, 8) })} /></Label>
            <Label label="GST"><Select className="!w-32" aria-label="GST for new services" value={defaults.taxRateId} onChange={(e) => setDefaults({ ...defaults, taxRateId: e.target.value })}><option value="">Choose…</option>{rates.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></Label>
          </div>
        )}

        {many ? (
          <div className="grid md:grid-cols-[13rem_minmax(0,1fr)] gap-4 items-start">
            <div className="rounded-xl border border-white/10 p-1.5 md:sticky md:top-4">
              {catGroups.map((g) => (
                <button key={g.title} type="button" aria-current={g === current ? 'true' : undefined} onClick={() => setArea(g.title)}
                  className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm text-left ${g === current ? 'bg-white/15 font-semibold' : 'hover:bg-white/5'}`}>
                  <span>{g.title}</span><span className="text-xs text-white/45 font-normal">{g.rows.filter((r) => r.item).length}/{g.rows.length}</span>
                </button>
              ))}
            </div>
            {table(current)}
          </div>
        ) : (
          <div className="space-y-4">{shown.filter((g) => !searching || g.rows.some(keep)).map(table)}</div>
        )}
        {searching && !groups.some((g) => g.rows.some(keep)) && <p className="text-sm text-white/50">No service matches “{query}”.</p>}
        {supplyFor && <Supplies item={supplyFor} products={products} onClose={() => setSupplyFor(null)} />}
        <p className="text-xs text-white/40">Products for sale (jewellery, aftercare) are managed under Stock.</p>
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
    <div className={`px-3 py-2.5 flex flex-wrap md:flex-nowrap gap-x-2 gap-y-1 items-start ${!it ? 'bg-white/[0.02]' : ''} ${it && !it.active ? 'opacity-60' : ''}`}>
      <div className="basis-full md:basis-auto md:flex-1 min-w-0 space-y-1">
        <Input className={`!py-1.5 ${!it ? 'text-white/70' : ''}`} aria-label="Name on the bill" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/50">
          <label className="flex items-center gap-1">SAC/HSN
            <input className="w-20 bg-transparent border-b border-white/20 focus:border-white/60 outline-none text-white/80 px-0.5 py-0" aria-label="SAC / HSN" value={f.sacHsn} onChange={(e) => setF({ ...f, sacHsn: e.target.value.replace(/\D/g, '').slice(0, 8) })} />
          </label>
          {!it && <span className="text-amber-200/80">Not offered yet{!ready && ' · enter a price to offer it'}</span>}
          {!it && ready && <Button size="sm" busy={busy} disabled={busy} onClick={save}>Offer</Button>}
          {it && changed && <Button size="sm" busy={busy} disabled={!ready || busy} onClick={save}>Save changes</Button>}
          {it && !it.active && <span>Hidden from bills</span>}
          {it && !changed && <button type="button" className="underline hover:text-white" onClick={() => onSupplies(it)}>Supplies</button>}
          {it && !changed && <button type="button" className="underline hover:text-white" onClick={() => api.patch(`/catalog/${it.id}`, { active: !it.active }).then(() => onDone(it.active ? `${it.name} hidden.` : `${it.name} offered again.`)).catch(onError)}>{it.active ? 'Hide' : 'Show again'}</button>}
        </div>
      </div>
      {quoted
        ? <span className="w-28 shrink-0 text-xs text-white/60 pt-2 text-right">Set on each bill</span>
        : <Input className="!w-28 shrink-0 text-right" type="number" min="1" aria-label="Price" placeholder="₹" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />}
      <Select className="!w-24 shrink-0" aria-label="GST" value={f.taxRateId} onChange={(e) => setF({ ...f, taxRateId: e.target.value })}>
        <option value="">GST…</option>{rates.map((r) => <option key={r.id} value={r.id}>{r.name.replace(/^GST\s*/i, '')}</option>)}
      </Select>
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
          { key: 'a', label: '', render: (r) => r.active && <Button size="sm" variant="secondary" onClick={() => api.post(`/consents/kiosks/${r.id}/deactivate`).then(load).catch(setError)}>Turn off</Button> },
        ]} />
        <form onSubmit={add} className="flex gap-2 items-end">
          <Label label="Tablet name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Front desk iPad" required /></Label>
          <Button type="submit">Register tablet</Button>
        </form>
      </div>
    </Panel>
  );
}

// ── Settings building blocks: a titled card of rows; each row = what it is (left) and its control (right) ──

export function Card({ title, hint, children, right }) {
  return (
    <section className="rounded-xl border border-white/10">
      <div className="flex items-start justify-between gap-3 px-4 pt-3 pb-2">
        <div><h3 className="font-semibold">{title}</h3>{hint && <p className="text-xs text-white/50 mt-0.5">{hint}</p>}</div>
        {right}
      </div>
      <div className="divide-y divide-white/10">{children}</div>
    </section>
  );
}

export function Row({ label, hint, children }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5">
      <div className="min-w-0 flex-1 basis-56"><div className="text-sm">{label}</div>{hint && <div className="text-xs text-white/45">{hint}</div>}</div>
      <div className="flex items-center gap-2 shrink-0">{children}</div>
    </div>
  );
}

/**
 * A number box with its unit written inside it, e.g. [ 7      days ] or [ ₹ 2000 ]. Every box has the same width
 * and sits at the right of its row, so boxes line up in one column down a card whatever the unit.
 */
export function Num({ value, onChange, before, after, step = 'any', min = 0, max, width, ...rest }) {
  const unit = (side, text) => text && (
    <span className={`pointer-events-none absolute inset-y-0 ${side} flex items-center text-sm text-white/45`}>{text}</span>
  );
  return (
    <span className="relative inline-block w-40">
      {unit('left-3', before)}
      <Input className="!w-full" type="number" min={min} max={max} step={step} value={value} onChange={onChange}
        style={{ paddingLeft: before ? '1.75rem' : undefined, paddingRight: after ? `calc(${String(after).length}ch + 1.25rem)` : undefined }} {...rest} />
      {unit('right-3', after)}
    </span>
  );
}

export function Toggle({ checked, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={!!checked} aria-label={label} onClick={() => onChange(!checked)}
      className={`relative w-10 h-6 rounded-full transition-colors ${checked ? 'bg-emerald-500' : 'bg-white/20'}`}>
      <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${checked ? 'translate-x-4' : ''}`} />
    </button>
  );
}

export const HOURS = Array.from({ length: 24 }, (_, h) => [h, `${((h + 11) % 12) + 1}:00 ${h < 12 ? 'am' : 'pm'}`]);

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
    const ints = ['firstVisitBonus', 'newCategoryBonus', 'referralBonus', 'referralMinBill', 'referralYearlyCap', 'redeemMinPoints', 'redeemMaxPctOfBill', 'pendingDays', 'expiryMonths'];
    try {
      setForm(await api.put('/loyalty/settings', {
        enabled: form.enabled,
        ...Object.fromEntries(ints.map((k) => [k, Number(form[k])])),
        birthdayMultiplier: Number(form.birthdayMultiplier),
        earnPercent: Number(form.earnPercent),
        pointValue: Number(form.pointValue),
        tiers: form.tiers.map((t) => ({ ...t, minSpend: Number(t.minSpend), multiplier: Number(t.multiplier) })),
      }));
      setSaved(true);
    } catch (err) { setError(err); }
  };
  const n = (k, props = {}) => <Num value={form[k]} onChange={num(k)} {...props} />;
  const pct = Number(form.earnPercent) || 0; const val = Number(form.pointValue) || 0;
  const pts = val > 0 ? Math.floor((1000 * pct) / 100 / val) : 0;
  const setTier = (i, patch) => { setSaved(false); setForm({ ...form, tiers: form.tiers.map((x, j) => (j === i ? { ...x, ...patch } : x)) }); };
  return (
    <Panel title="Loyalty points" actions={<span className="flex items-center gap-2 text-sm">{form.enabled ? 'On' : 'Off'}<Toggle label="Loyalty points on" checked={form.enabled} onChange={(v) => { setSaved(false); setForm({ ...form, enabled: v }); }} /></span>}>
      <form onSubmit={save} className="space-y-4">
        <ErrorBox error={error} />
        {saved && <Notice>Saved. New rules apply to bills from now on; the public rewards page updates within 5 minutes.</Notice>}
        <p className="text-sm text-white/55">
          Clients see these rules explained at <a className="underline" href={`${WEBSITE}/rewards`} target="_blank" rel="noreferrer">{WEBSITE.replace(/^https?:\/\//, '')}/rewards</a>, linked from every invoice. The page changes when you change these settings.
        </p>
        <Card title="Earning" hint={`Example: a ₹1,000 bill earns ${pts} points, worth ₹${Math.round(pts * val * 100) / 100} on a later bill.`}>
          <Row label="Clients earn" hint="Of the bill before tax">{n('earnPercent', { after: '%', step: '0.5', max: 50 })}</Row>
          <Row label="1 point is worth" hint="What a point takes off a bill">{n('pointValue', { before: '₹', step: '0.01', min: 0.01 })}</Row>
          <Row label="Birthday month" hint="Points multiplied during their birthday month">{n('birthdayMultiplier', { after: '× points', step: '0.25', min: 1 })}</Row>
        </Card>
        <Card title="Using points">
          <Row label="Usable after" hint="Covers the refund window">{n('pendingDays', { after: 'days' })}</Row>
          <Row label="Points expire after">{n('expiryMonths', { after: 'months' })}</Row>
          <Row label="Smallest amount used at once">{n('redeemMinPoints', { after: 'points' })}</Row>
          <Row label="Most of a bill paid with points" hint="Of the bill before tax">{n('redeemMaxPctOfBill', { after: '%', max: 100 })}</Row>
        </Card>
        <Card title="Bonus points">
          <Row label="First visit">{n('firstVisitBonus', { after: 'points' })}</Row>
          <Row label="Trying a new kind of service" hint="e.g. a tattoo client's first piercing">{n('newCategoryBonus', { after: 'points' })}</Row>
        </Card>
        <Card title="Referrals" hint="Only the client who referred gets the bonus; the friend earns their normal points">
          <Row label="Bonus for the client who referred">{n('referralBonus', { after: 'points' })}</Row>
          <Row label="Friend's first bill must be at least">{n('referralMinBill', { before: '₹', width: '!w-28' })}</Row>
          <Row label="Most referral rewards per client in a year">{n('referralYearlyCap', { after: 'a year' })}</Row>
        </Card>
        <Card title="Tiers" hint="Based on the last 12 months of spend before tax. Moving up is instant; moving down only at the yearly review, one tier at a time.">
          <div className="hidden sm:grid grid-cols-[1fr_10rem_10rem] gap-3 px-4 py-1.5 text-xs text-white/45"><span>Tier</span><span>From spend</span><span>Points</span></div>
          {form.tiers.map((t, i) => (
            <div key={t.key} className="grid grid-cols-[1fr_10rem_10rem] gap-3 items-center px-4 py-2">
              <Input className="max-w-[15rem]" value={t.name} onChange={(e) => setTier(i, { name: e.target.value })} aria-label="Tier name" />
              {i === 0 ? <span className="text-sm text-white/50 pl-3">Everyone</span> : <Num before="₹" width="!w-28" value={t.minSpend} onChange={(e) => setTier(i, { minSpend: e.target.value })} aria-label={`${t.name} starts at`} />}
              <Num after="×" step="0.05" min={1} width="!w-20" value={t.multiplier} onChange={(e) => setTier(i, { multiplier: e.target.value })} aria-label={`${t.name} multiplier`} />
            </div>
          ))}
        </Card>
        <div className="flex justify-end"><Button type="submit">Save loyalty rules</Button></div>
      </form>
    </Panel>
  );
}

/**
 * Every automatic WhatsApp message in one place: what goes out, when, and to whom. The settings live with the parts
 * of the system that send them (messages, bookings, follow-ups, the morning summary, payroll); this page edits them all.
 */
function WhatsAppSettings() {
  const [m, setM] = useState(null);
  const [b, setB] = useState(null);
  const [digest, setDigest] = useState(null);
  const [payroll, setPayroll] = useState(null);
  const [ret, setRet] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tpl, setTpl] = useState(null);
  const [wording, setWording] = useState(null);
  const [tplBusy, setTplBusy] = useState(false);
  const [tplNote, setTplNote] = useState(null);
  const loadTpl = useCallback(() => api.get('/messaging/templates/status').then(setTpl).catch(() => setTpl(null)), []);
  useEffect(() => { loadTpl(); }, [loadTpl]);
  useEffect(() => {
    api.get('/messaging/settings').then(setM).catch(setError);
    api.get('/booking/settings').then(setB).catch(() => setB(false));
    api.get('/agents/digest/settings').then(setDigest).catch(() => setDigest(false));
    api.get('/staff/payroll/settings').then(setPayroll).catch(() => setPayroll(false));
    api.get('/retention/settings').then(setRet).catch(() => setRet(false));
  }, []);
  if (!m) return <ErrorBox error={error} />;
  // Each setting opens the wording of the message(s) it sends, with Meta's approval.
  const tplOf = (names) => (tpl?.templates || []).filter((t) => names.includes(t.name));
  const words = (label, names) => {
    const list = tplOf(names);
    if (!list.length) return label;
    const worst = ['REJECTED', 'PAUSED', 'DISABLED', 'NOT_SUBMITTED', 'PENDING', 'IN_APPEAL', 'APPROVED'].find((st) => list.some((t) => t.status === st)) || list[0].status;
    const [tone, text] = TEMPLATE_STATUS[worst] || [undefined, worst];
    return (
      <button type="button" onClick={() => setWording({ label, names })} className="text-left group">
        <span className="underline decoration-white/25 underline-offset-4 group-hover:decoration-white">{label}</span>
        <span className="ml-2 align-middle"><Badge tone={tone}>{text}</Badge></span>
      </button>
    );
  };
  const submitAll = async () => {
    setTplBusy(true); setTplNote(null); setError(null);
    try {
      const r = await api.post('/messaging/templates/submit');
      setTpl((x) => ({ ...x, templates: r.templates }));
      setTplNote(`${r.submitted.length ? `Sent ${r.submitted.length} to Meta for approval.` : 'Nothing new to send.'}${r.failed.length ? ` ${r.failed.length} failed: ${r.failed.map((f) => `${TEMPLATE_TITLE[f.name] || f.name} (${f.error})`).join('; ')}` : ''}`);
    } catch (err) { setError(err); } finally { setTplBusy(false); }
  };
  const tplCount = (st) => (tpl?.templates || []).filter((t) => t.status === st).length;
  const edit = (setter, obj) => (k, v) => { setNotice(null); setter({ ...obj, [k]: v }); };
  const em = edit(setM, m);
  const on = (k) => <Toggle label={k} checked={!!m[k]} onChange={(v) => em(k, v)} />;
  const days = (k) => <Num value={m[k]} onChange={(e) => em(k, e.target.value)} min={1} width="!w-20" after="days after" />;

  const save = async (e) => {
    e.preventDefault();
    setError(null); setNotice(null); setBusy(true);
    const bools = ['invoiceReceipt', 'aftercare', 'healingCheckIn', 'reviewRequest', 'pmuTouchUp', 'piercingDownsize', 'pointsExpiring', 'sendOnly'];
    const ints = ['healingCheckInDays', 'reviewRequestDays', 'pmuTouchUpDays', 'piercingDownsizeDays', 'quietStartHour', 'quietEndHour'];
    try {
      await api.put('/messaging/settings', {
        ...Object.fromEntries(bools.map((k) => [k, !!m[k]])),
        ...Object.fromEntries(ints.map((k) => [k, Number(m[k])])),
        ...(m.reviewLink ? { reviewLink: m.reviewLink } : {}),
        chatNumber: m.chatNumber || '',
      });
      if (b) setB(await api.put('/booking/settings', { sendConsentLink: !!b.sendConsentLink, reminderHoursBefore: Number(b.reminderHoursBefore) }));
      if (digest) setDigest(await api.put('/agents/digest/settings', { enabled: !!digest.enabled, sendHour: Number(digest.sendHour), aiHighlights: !!digest.aiHighlights, ...(digest.phone ? { phone: digest.phone } : {}) }));
      if (payroll) setPayroll(await api.put('/staff/payroll/settings', { defaultSendPayslip: !!payroll.defaultSendPayslip }));
      if (ret) setRet(await api.put('/retention/settings', { autoSend: !!ret.autoSend }));
      setNotice('Saved.');
    } catch (err) { setError(err); } finally { setBusy(false); }
  };
  const sendSummaryNow = async () => {
    setError(null);
    try { await api.post('/agents/digest/send-now'); setNotice(digest.phone ? 'Summary sent to WhatsApp.' : 'Summary updated. Add your number to get it on WhatsApp.'); } catch (err) { setError(err); }
  };

  return (
    <Panel title="WhatsApp messages">
      <form onSubmit={save} className="space-y-4">
        {m.testMode && (
          <div className="rounded-lg border border-amber-300/40 bg-amber-400/10 text-amber-100 px-4 py-3 text-sm">
            Test mode: WhatsApp isn't connected here, so messages are recorded but not sent.
          </div>
        )}
        <ErrorBox error={error} />
        {notice && <Notice>{notice}</Notice>}
        <p className="text-sm text-white/55">
          Everything the studio sends on WhatsApp by itself. Click a message to see or change its wording; Meta approves each wording before it can be sent. Offers you send to many clients at once are in <b className="text-white/80">Promotions</b>.
        </p>
        {tpl && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm">
            <span>
              <strong>{tplCount('APPROVED')}</strong> <span className="text-white/60">of {tpl.templates.length} wordings approved by Meta</span>
              {tplCount('PENDING') > 0 && <span className="text-amber-200"> · {tplCount('PENDING')} waiting</span>}
              {tplCount('REJECTED') > 0 && <span className="text-red-300"> · {tplCount('REJECTED')} rejected</span>}
              {tplCount('NOT_SUBMITTED') > 0 && <span className="text-white/60"> · {tplCount('NOT_SUBMITTED')} not submitted</span>}
              {!tpl.connected && <span className="text-white/50"> · connect WhatsApp to submit</span>}
              {tpl.error && <span className="text-red-300"> · WhatsApp: {tpl.error}</span>}
            </span>
            {tpl.canSubmit && (
              <span className="flex gap-2">
                <Button type="button" variant="secondary" onClick={() => { setTplNote(null); loadTpl(); }}>Refresh</Button>
                {tplCount('NOT_SUBMITTED') > 0 && <Button type="button" busy={tplBusy} onClick={submitAll}>Submit all {tplCount('NOT_SUBMITTED')} to Meta</Button>}
              </span>
            )}
          </div>
        )}
        {tplNote && <Notice>{tplNote}</Notice>}
        {wording && (
          <Drawer title={wording.label} onClose={() => setWording(null)}>
            <div className="space-y-3">
              <p className="text-sm text-white/55">
                The exact message clients get. Blanks like {'{{1}}'} are filled in by the system (name, service, date…).
                {tplOf(wording.names).length > 1 && ' Each client gets only the one that fits their visit.'}
              </p>
              <ul className="space-y-2">
                {tplOf(wording.names).map((t) => (
                  <TemplateRow key={t.name} t={t} canSubmit={tpl.canSubmit} startOpen={wording.names.length === 1}
                    onChanged={(templates, note) => { setTpl((x) => ({ ...x, templates })); setTplNote(note); }} />
                ))}
              </ul>
              {tplNote && <Notice>{tplNote}</Notice>}
            </div>
          </Drawer>
        )}

        <Card title="Your numbers">
          <Row label="Usual WhatsApp number" hint="Where clients chat with you; messages link to it">
            <Input className="!w-48" value={m.chatNumber || ''} onChange={(e) => em('chatNumber', e.target.value)} placeholder="+91 98450 12345" />
          </Row>
          <Row label="Messaging number only sends" hint="Anyone who writes to it gets one reply pointing to your usual number. YES and STOP still work.">{on('sendOnly')}</Row>
        </Card>

        {b && (
          <Card title="Appointments">
            <Row label={words('Booking confirmation', ['booking_confirmation', 'booking_tattoo_advance', 'booking_piercing_advance', 'booking_pmu_advance'])} hint="Sent when an appointment is booked or moved. With an advance received: the tattoo, piercing or PMU version with the payment summary; otherwise the general one"><span className="text-sm text-white/50">Always</span></Row>
            <Row label={words('Inquiry thank-you', ['inquiry_received'])} hint="Sent when you note an inquiry in Appointments → Inquiries (you can untick it there)"><span className="text-sm text-white/50">From Inquiries</span></Row>
            <Row label={words('Consent form at the studio', ['consent_in_studio'])} hint="Sent when you tap Send consent form in Forms, while the client is at the studio"><span className="text-sm text-white/50">From Forms</span></Row>
            <Row label={words('Consent form with the booking', ['consent_link'])} hint="Off: the form is sent at the studio instead">
              <Toggle label="sendConsentLink" checked={!!b.sendConsentLink} onChange={(v) => edit(setB, b)('sendConsentLink', v)} />
            </Row>
            <Row label={words('Reminder before the appointment', ['appointment_reminder', 'appointment_reminder_confirmed', 'appointment_reminder_soon'])} hint="Asks again (Confirm / Reschedule) only if they haven't confirmed yet; otherwise just a reminder. A short reminder also goes 2 hours before.">
              <Num value={b.reminderHoursBefore} onChange={(e) => edit(setB, b)('reminderHoursBefore', e.target.value)} min={2} max={72} width="!w-24" after="hours" />
            </Row>
          </Card>
        )}

        <Card title="Bills">
          <Row label={words('Thank-you message with invoice', ['visit_thanks', 'invoice_receipt'])} hint="Right after billing: thank you, the invoice PDF and, after a tattoo, piercing or PMU, the aftercare guide">{on('invoiceReceipt')}</Row>
        </Card>

        <Card title="After a visit">
          <Row label={words('Aftercare guide', ['visit_thanks', 'aftercare_tattoo', 'aftercare_piercing', 'aftercare_pmu'])} hint="Inside the thank-you message; sent on its own only when that is off.">{on('aftercare')}</Row>
          <Row label={words('Healing check-in', ['healing_checkin'])}>{m.healingCheckIn && days('healingCheckInDays')}{on('healingCheckIn')}</Row>
          <Row label={words('Google review request', ['review_request'])} hint={m.reviewRequest && !m.reviewLink ? 'Add the review link below, or nothing is sent' : undefined}>{m.reviewRequest && days('reviewRequestDays')}{on('reviewRequest')}</Row>
          {m.reviewRequest && (
            <Row label="Google review link">
              <Input className="!w-72" value={m.reviewLink || ''} onChange={(e) => em('reviewLink', e.target.value)} placeholder="https://g.page/r/…/review" />
            </Row>
          )}
          <Row label={words('PMU touch-up reminder', ['pmu_touchup_reminder'])}>{m.pmuTouchUp && days('pmuTouchUpDays')}{on('pmuTouchUp')}</Row>
          <Row label={words('Piercing downsize reminder', ['piercing_downsize_reminder'])}>{m.piercingDownsize && days('piercingDownsizeDays')}{on('piercingDownsize')}</Row>
        </Card>

        <Card title="Offers and loyalty">
          {ret && (
            <Row label={words('Follow-up offers without asking me', ['winback', 'pmu_refresh'])} hint="Win-back and PMU refresh to clients who haven't been back. Off: you approve each one in Follow-ups.">
              <Toggle label="autoSend" checked={!!ret.autoSend} onChange={(v) => edit(setRet, ret)('autoSend', v)} />
            </Row>
          )}
          <Row label={words('Points about to expire', ['points_expiring'])} hint="30 days before">{on('pointsExpiring')}</Row>
        </Card>

        {(digest || payroll) && (
          <Card title="To you and staff">
            {digest && (
              <>
                <Row label={words('Morning summary', ['owner_daily_summary'])} hint="Yesterday's takings, today's appointments and what needs you">
                  <Toggle label="digest" checked={!!digest.enabled} onChange={(v) => edit(setDigest, digest)('enabled', v)} />
                </Row>
                {digest.enabled && (
                  <>
                    <Row label="Your WhatsApp number"><PhoneInput className="w-72" value={digest.phone || ''} onChange={(v) => edit(setDigest, digest)('phone', v)} /></Row>
                    <Row label="Send at">
                      <Select className="!w-28" value={digest.sendHour} onChange={(e) => edit(setDigest, digest)('sendHour', e.target.value)} aria-label="Summary time">
                        {[6, 7, 8, 9, 10, 11].map((h) => <option key={h} value={h}>{h}:00 am</option>)}
                      </Select>
                    </Row>
                    <Row label="Add a short AI-written note"><Toggle label="aiHighlights" checked={!!digest.aiHighlights} onChange={(v) => edit(setDigest, digest)('aiHighlights', v)} /></Row>
                    <Row label="Today's summary"><Button type="button" variant="secondary" onClick={sendSummaryNow}>Send now</Button></Row>
                  </>
                )}
              </>
            )}
            {payroll && (
              <Row label={words('Payslips', ['payslip'])} hint="Sent when you finalise the month's payroll; you can still untick a person there">
                <Toggle label="payslips" checked={!!payroll.defaultSendPayslip} onChange={(v) => edit(setPayroll, payroll)('defaultSendPayslip', v)} />
              </Row>
            )}
          </Card>
        )}

        <Card title="Quiet hours" hint="Reminders and offers wait until morning. Bills and aftercare still go out straight away.">
          <Row label="No messages between">
            <Select className="!w-28" value={m.quietStartHour} onChange={(e) => em('quietStartHour', e.target.value)} aria-label="Quiet from">{HOURS.map(([h, t]) => <option key={h} value={h}>{t}</option>)}</Select>
            <span className="text-sm text-white/60">and</span>
            <Select className="!w-28" value={m.quietEndHour} onChange={(e) => em('quietEndHour', e.target.value)} aria-label="Quiet until">{HOURS.map(([h, t]) => <option key={h} value={h}>{t}</option>)}</Select>
          </Row>
        </Card>
        <div className="flex justify-end"><Button type="submit" busy={busy}>Save WhatsApp settings</Button></div>
      </form>
    </Panel>
  );
}

const TEMPLATE_STATUS = {
  APPROVED: ['ok', 'Approved'], PENDING: ['warn', 'Waiting for Meta'], IN_APPEAL: ['warn', 'In appeal'],
  REJECTED: ['danger', 'Rejected'], PAUSED: ['danger', 'Paused'], DISABLED: ['danger', 'Disabled'], NOT_SUBMITTED: [undefined, 'Not submitted'],
};

const TEMPLATE_TITLE = {
  visit_thanks: 'Thank-you with invoice and aftercare', invoice_receipt: 'Invoice only', aftercare_tattoo: 'Tattoo aftercare', aftercare_piercing: 'Piercing aftercare', aftercare_pmu: 'PMU aftercare',
  healing_checkin: 'Healing check-in', review_request: 'Google review request', pmu_touchup_reminder: 'PMU touch-up reminder',
  piercing_downsize_reminder: 'Piercing downsize reminder', booking_confirmation: 'Booking confirmation', booking_tattoo_advance: 'Tattoo booking, advance received', booking_piercing_advance: 'Piercing booking, advance received', booking_pmu_advance: 'PMU booking, advance received', consent_link: 'Consent form link', consent_in_studio: 'Consent form at the studio',
  inquiry_received: 'Inquiry thank-you', appointment_reminder: 'Appointment reminder (not confirmed yet)', appointment_reminder_confirmed: 'Appointment reminder (already confirmed)', appointment_reminder_soon: 'Same-day reminder', owner_daily_summary: 'Your morning summary',
  payslip: 'Payslip', winback: 'Win-back', pmu_refresh: 'PMU colour refresh', points_expiring: 'Points expiring',
};
/** When each message goes out, where one setting has more than one message (each client gets only one of them). */
const TEMPLATE_WHEN = {
  visit_thanks: 'Sent after a bill with a tattoo, piercing or PMU.',
  invoice_receipt: 'Sent instead when the bill has no tattoo, piercing or PMU: jewellery or products, a downsize.',
  aftercare_tattoo: 'Sent on its own only when the thank-you message is switched off.',
  aftercare_piercing: 'Sent on its own when the thank-you message is off, or when a tattoo was on the same bill (the thank-you covers the tattoo).',
  aftercare_pmu: 'Sent on its own when the thank-you message is off, or when a tattoo or piercing was on the same bill.',
  appointment_reminder: 'Sent the day before (the hours you set) when the client hasn\'t confirmed yet. Confirm marks the appointment confirmed; Reschedule puts it on the desk\'s Needs attention list and sends the client your chat number.',
  appointment_reminder_confirmed: 'Sent the day before instead, when the appointment is already confirmed: just a reminder, no buttons.',
  consent_in_studio: 'Sent when the client is at the studio and you tap Send consent form (Forms).',
  booking_confirmation: 'Every booking with no advance (any service): no payment details. Confirm marks the appointment confirmed; Reschedule puts it on the desk\'s Needs attention list.',
  booking_tattoo_advance: 'Tattoo bookings with an advance received: design, style and the payment summary.',
  booking_piercing_advance: 'Piercing bookings with an advance received: the payment summary.',
  booking_pmu_advance: 'PMU bookings with an advance received: the payment summary.',
  consent_link: 'Sent with the booking confirmation, only if switched on.',
  appointment_reminder_soon: 'Sent 2 hours before.',
  inquiry_received: 'Sent as soon as an inquiry is noted (a call, a message, a walk-in). {{2}} is what they asked about.',
  winback: 'To clients not seen for a while.',
  pmu_refresh: 'To PMU clients about a year after their procedure.',
};

/** The file WhatsApp shows at the top of the message, which the client taps to open. */
const TEMPLATE_ATTACHMENT = {
  visit_thanks: ['The invoice PDF', 'Invoice IA-2026-27-0042.pdf'],
  invoice_receipt: ['The invoice PDF', 'Invoice IA-2026-27-0042.pdf'],
  aftercare_tattoo: ['The tattoo aftercare guide PDF', 'Tattoo aftercare.pdf'],
  aftercare_piercing: ['The piercing aftercare guide PDF', 'Piercing aftercare.pdf'],
  payslip: ["The month's payslip PDF", 'Payslip 2026-11.pdf'],
};

/** What each blank stands for, e.g. {{1}} Client's first name · Priya. */
function Blanks({ fields, name }) {
  const file = TEMPLATE_ATTACHMENT[name];
  if (!fields?.length && !file) return null;
  return (
    <div className="rounded-lg bg-white/5 px-3 py-2">
      {file && (
        <div className="text-xs mb-2 pb-2 border-b border-white/10">
          <span className="text-white/50">Attached on top of the message (not a link): </span>
          <span className="text-white/85">📎 {file[0]}</span><span className="text-white/40"> · e.g. {file[1]}</span>
        </div>
      )}
      <div className="text-xs text-white/50 mb-1">The system fills in</div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        {fields.map((f, i) => (
          <React.Fragment key={i}>
            <dt className="font-mono text-amber-200/90">{`{{${i + 1}}}`}</dt>
            <dd className="text-white/80">{f.label}{f.example && <span className="text-white/40"> · e.g. {f.example}</span>}</dd>
          </React.Fragment>
        ))}
      </dl>
    </div>
  );
}

/** The public website (rewards page, aftercare guides). */
const WEBSITE = (process.env.REACT_APP_WEBSITE_URL || 'https://inkatelier.in').replace(/\/$/, '');
const REWARDS = `${WEBSITE}/rewards`;
const POINTS_LINES = [
  ['pointsLineEarned', 'When the bill earned points', '{earned} points earned, {date} they can be used from, {balance} total, {link} the rewards page', { earned: 24, date: '26 Dec', balance: 124, link: REWARDS }],
  ['pointsLineNone', 'When the bill earned no points', '{balance} total, {link} the rewards page', { balance: 124, link: REWARDS }],
  ['pointsLineOff', 'When loyalty points are switched off', '{link} the rewards page', { link: REWARDS }],
];

/** The loyalty line of the invoice messages in the studio's own words; the system only puts in the numbers. */
function PointsLineEditor() {
  const [s, setS] = useState(null);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get('/messaging/settings').then(setS).catch(setError); }, []);
  if (!s) return <ErrorBox error={error} />;
  const save = async () => {
    setBusy(true); setError(null); setSaved(false);
    try {
      const r = await api.put('/messaging/settings', Object.fromEntries(POINTS_LINES.map(([k]) => [k, s[k]])));
      setS(r); setSaved(true);
    } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const fill = (line, v) => String(line || '').replace(/\{(\w+)\}/g, (all, k) => (k in v ? v[k] : all));
  return (
    <div className="rounded-lg border border-white/10 px-3 py-3 space-y-3">
      <div>
        <div className="text-sm font-medium">Loyalty points line</div>
        <p className="text-xs text-white/50">Your wording; the system only puts in the numbers. One line each, no line breaks. Used in both invoice messages.</p>
      </div>
      <ErrorBox error={error} />
      {POINTS_LINES.map(([k, label, tokens, ex]) => (
        <div key={k} className="space-y-1">
          <div className="text-xs text-white/70">{label} <span className="text-white/40">· you can use {tokens}</span></div>
          <Input  value={s[k] || ''} onChange={(e) => { setSaved(false); setS({ ...s, [k]: e.target.value }); }} aria-label={label} />
          <div className="text-xs text-white/45">e.g. {fill(s[k], ex)}</div>
        </div>
      ))}
      <div className="flex items-center gap-3">
        <Button type="button" variant="secondary" busy={busy} onClick={save}>Save points line</Button>
        {saved && <span className="text-xs text-emerald-300">Saved. Used from the next bill; no Meta approval needed.</span>}
      </div>
    </div>
  );
}

const fillExample = (text, fields) => text.replace(/\{\{(\d+)\}\}/g, (all, n) => fields?.[Number(n) - 1]?.example || all);

/** One template: its status, wording (editable, same blanks) and, if not on Meta yet, a submit button. */
function TemplateRow({ t, canSubmit, onChanged, startOpen = false }) {
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(startOpen);
  const [text, setText] = useState(t.text);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [tone, label] = TEMPLATE_STATUS[t.status] || [undefined, t.status];
  const reviewing = ['PENDING', 'IN_APPEAL'].includes(t.status);
  const blanks = Array.from({ length: t.variables }, (_, i) => `{{${i + 1}}}`);
  const save = async (value) => {
    setBusy('save'); setError(null);
    try {
      const r = await api.put(`/messaging/templates/${t.name}`, { text: value });
      setEditing(false);
      const title = TEMPLATE_TITLE[t.name] || t.name;
      onChanged(r.templates, r.error ? `Saved, but Meta refused the change: ${r.error}` : r.sentToMeta ? `${title}: new wording sent to Meta for approval.` : `${title}: wording saved.`);
    } catch (e) { setError(e); } finally { setBusy(null); }
  };
  const submitOne = async () => {
    setBusy('submit'); setError(null);
    try {
      const r = await api.post(`/messaging/templates/submit?only=${t.key}`);
      const title = TEMPLATE_TITLE[t.name] || t.name;
      onChanged(r.templates, r.failed.length ? `${title}: ${r.failed[0].error}` : `${title}: sent to Meta for approval.`);
    } catch (e) { setError(e); } finally { setBusy(null); }
  };
  return (
    <li className="rounded-xl border border-white/10 bg-black/30">
      <details open={startOpen || undefined} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary className="flex items-start justify-between gap-3 cursor-pointer px-4 py-3 list-none">
          <span className="min-w-0">
            <span className="block text-sm font-medium">
              {TEMPLATE_TITLE[t.name] || t.name}
              {t.header && <span className="ml-2 text-xs font-normal text-white/45">with PDF</span>}
              {t.category === 'MARKETING' && <span className="ml-2 text-xs font-normal text-white/45">marketing</span>}
              {t.edited && <span className="ml-2 text-xs font-normal text-amber-200/80">your wording</span>}
            </span>
            {open && TEMPLATE_WHEN[t.name] && <span className="block text-xs text-white/50 mt-0.5">{TEMPLATE_WHEN[t.name]}</span>}
            {!open && <span className="block text-sm text-white/55 truncate">{t.text}</span>}
          </span>
          <Badge tone={tone}>{label}</Badge>
        </summary>
        <div className="px-4 pb-4 space-y-2">
          <ErrorBox error={error} />
          {editing ? (
            <>
              <Textarea rows={Math.min(14, Math.max(4, text.split('\n').length + 2))} value={text} onChange={(e) => setText(e.target.value)} aria-label={`Wording of ${t.name}`} />
              <Blanks fields={t.fields} name={t.name} />
              <div className="rounded-lg border border-white/10 px-3 py-2">
                <div className="text-xs text-white/50 mb-1">Preview with example details</div>
                <p className="text-sm text-white/85 whitespace-pre-line">{fillExample(text, t.fields)}</p>
                {t.buttons && <div className="flex flex-wrap gap-2 mt-2">{t.buttons.map((x) => <span key={x} className="rounded-md border border-white/15 px-3 py-1 text-xs text-white/80">{x}</span>)}</div>}
              </div>
              <p className="text-xs text-white/50">
                Use any of the blanks {blanks.join(', ')} and leave out the ones you don't want (e.g. the artist); the system fills them in. {text.length}/1024 characters.
                {t.metaId && !reviewing && ' Saving sends the new wording to Meta; the old one keeps working until it is approved.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" busy={busy === 'save'} onClick={() => save(text)}>{t.metaId ? 'Save and send to Meta' : 'Save'}</Button>
                <Button type="button" variant="secondary" onClick={() => { setEditing(false); setText(t.text); setError(null); }}>Cancel</Button>
                {text !== t.defaultText && <Button type="button" variant="secondary" onClick={() => setText(t.defaultText)}>Use original wording</Button>}
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-white/80 whitespace-pre-line">{t.text}</p>
              {t.buttons && <div className="flex flex-wrap gap-2">{t.buttons.map((x) => <span key={x} className="rounded-md border border-white/15 px-3 py-1 text-xs text-white/80">{x}</span>)}</div>}
              {t.missingButtons && <p className="text-xs text-amber-200">WhatsApp's approved version doesn't have these buttons yet. Edit wording, then Save and send to Meta, to add them (until approved, it goes out without buttons).</p>}
              <Blanks fields={t.fields} name={t.name} />
              {['visit_thanks', 'invoice_receipt'].includes(t.name) && <PointsLineEditor />}
              <p className="text-xs text-white/35 font-mono">{t.name}</p>
              {t.reason && <p className="text-xs text-red-300">Meta's reason: {t.reason.replace(/_/g, ' ').toLowerCase()}</p>}
              {t.metaCategory && <p className="text-xs text-amber-200">Meta filed this as {t.metaCategory.toLowerCase()} (affects the price per message).</p>}
              <div className="flex flex-wrap gap-2">
                {reviewing
                  ? <span className="text-xs text-white/50">Meta is reviewing this wording; you can edit it once it's approved or rejected.</span>
                  : <Button type="button" variant="secondary" onClick={() => { setText(t.text); setEditing(true); }}>Edit wording</Button>}
                {canSubmit && t.status === 'NOT_SUBMITTED' && <Button type="button" busy={busy === 'submit'} onClick={submitOne}>Submit to Meta</Button>}
              </div>
            </>
          )}
        </div>
      </details>
    </li>
  );
}

const COST_STATUS = {
  connected: ['ok', 'Connected'], test: ['warn', 'Test mode'], off: [undefined, 'Off'], external: ['info', 'Billed separately'],
};
const rupee = (n) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;

/** Every service the studio system pays for: what it does, how it's charged, and this month's usage where measurable. */
function PaidServices() {
  const [d, setD] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { api.get('/costs').then(setD).catch(setError); }, []);
  if (!d) return <ErrorBox error={error} />;
  // Saved straight away; the page reloads to show the right note for that choice.
  const setAuto = async (key, on) => {
    setD((x) => ({ ...x, services: x.services.map((s) => (s.key === key ? { ...s, autoRenew: on } : s)) }));
    try { await api.put('/costs/settings', { autoRenew: { [key]: on } }); setD(await api.get('/costs')); } catch (e) { setError(e); }
  };
  const monthName = new Date(`${d.month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  return (
    <Panel title="Paid services">
      <div className="space-y-5">
        <div className="rounded-xl border border-white/10 bg-black/30 px-4 py-3 flex flex-wrap items-end justify-between gap-4">
          <div className="flex gap-8">
            <div>
              <div className="text-sm text-white/60">Services, {monthName} so far</div>
              <div className="text-2xl font-semibold">{rupee(d.services.filter((x) => x.key !== 'meta_ads').reduce((a, x) => a + (x.monthInr || 0), 0))}</div>
            </div>
            <div>
              <div className="text-sm text-white/60">Ad spend</div>
              <div className="text-2xl font-semibold">{rupee(d.services.find((x) => x.key === 'meta_ads')?.monthInr)}</div>
            </div>
          </div>
          <p className="text-xs text-white/50 max-w-md">
            WhatsApp, AI, ads and storage are counted here as they happen (WhatsApp and AI are estimates; your bills are the final word).
            Railway, Vercel and the domain bill you directly: open their billing pages below.
          </p>
        </div>

        <ul className="grid lg:grid-cols-2 gap-3">
          {d.services.map((x) => {
            const [tone, label] = COST_STATUS[x.status] || [undefined, x.status];
            return (
              <li key={x.key} className="rounded-xl border border-white/10 bg-black/30 p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold">{x.name}</div>
                    <div className="text-sm text-white/60">{x.purpose}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <Badge tone={tone}>{label}</Badge>
                    {x.monthInr != null && <div className="text-lg font-semibold mt-1">{rupee(x.monthInr)}</div>}
                  </div>
                </div>
                {x.statusNote && (
                  <div className={x.warn ? 'text-sm rounded-lg px-3 py-2 bg-amber-400/10 text-amber-100 border border-amber-300/40' : 'text-xs text-white/50'}>{x.statusNote}</div>
                )}
                {x.usage?.length > 0 && (
                  <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
                    {x.usage.map((u) => (
                      <React.Fragment key={u.label}><dt className="text-white/60">{u.label}</dt><dd className="text-right">{u.value}</dd></React.Fragment>
                    ))}
                  </dl>
                )}
                <div className="flex items-center justify-between gap-3 rounded-lg bg-white/5 px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-sm">{x.autoRenew ? 'Auto-renew on' : 'Manual'}</div>
                    <div className={`text-xs ${x.autoRenew ? 'text-white/50' : 'text-amber-200'}`}>
                      {x.autoRenew ? 'Renews or charges your card by itself' : x.renewNote}
                    </div>
                  </div>
                  <Toggle label={`Auto-renew ${x.name}`} checked={!!x.autoRenew} onChange={(v) => setAuto(x.key, v)} />
                </div>
                <div className="mt-auto flex items-end justify-between gap-3 pt-1 border-t border-white/10">
                  <p className="text-xs text-white/50 pt-2">{x.pricing}</p>
                  {x.billingUrl && <a href={x.billingUrl} target="_blank" rel="noreferrer" className="text-xs underline text-white/70 hover:text-white shrink-0 pt-2">Billing ↗</a>}
                </div>
              </li>
            );
          })}
        </ul>

        <ExpenseAutomation />

        <div>
          <div className="text-sm font-medium mb-1">Free services also used</div>
          <ul className="text-sm text-white/60 space-y-0.5">
            {d.free.map((f) => <li key={f.name}><span className="text-white/80">{f.name}</span>: {f.purpose}</li>)}
          </ul>
        </div>
      </div>
    </Panel>
  );
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const lastMonth = () => { const t = todayIndia(); const [y, m] = t.slice(0, 7).split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };

/** Adds each month's paid services to Expenses on the 1st: measured ones automatically, fixed plans from here. */
function ExpenseAutomation() {
  const [s, setS] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(null);
  useEffect(() => { api.get('/costs/settings').then(setS).catch(setError); }, []);
  if (!s) return <ErrorBox error={error} />;
  const set = (k, v) => { setNotice(null); setS({ ...s, [k]: v }); };
  const num = (k) => (s[k] === '' || s[k] == null ? null : Number(s[k]));
  const save = async () => {
    setBusy('save'); setError(null);
    try {
      setS(await api.put('/costs/settings', {
        addAsExpenses: !!s.addAsExpenses, fromMonth: s.fromMonth,
        vercelMonthly: num('vercelMonthly'), railwayMonthly: num('railwayMonthly'), zohoMonthly: num('zohoMonthly'),
        domainYearly: num('domainYearly'), domainRenewMonth: num('domainRenewMonth'),
      }));
      setNotice('Saved.');
    } catch (err) { setError(err); } finally { setBusy(null); }
  };
  const addNow = async () => {
    setBusy('add'); setError(null);
    try {
      const r = await api.post(`/costs/expenses?month=${lastMonth()}`);
      setNotice(r.added ? `Added ${r.added} expense${r.added === 1 ? '' : 's'} for ${r.month}. See Billing → Expenses.` : `Nothing new to add for ${r.month}.`);
    } catch (err) { setError(err); } finally { setBusy(null); }
  };
  const amount = (k, after) => <Num value={s[k] ?? ''} onChange={(e) => set(k, e.target.value)} before="₹" after={after} width="!w-36" />;
  return (
    <Card title="Add to expenses every month" hint="On the 1st, last month's paid services are added to Billing → Expenses, so your profit and the accountant's files include them.">
      <ErrorBox error={error} />
      {notice && <div className="px-4"><Notice>{notice}</Notice></div>}
      <Row label="Add them automatically" hint="Ad spend is exact; WhatsApp and AI are marked as estimates until you enter the invoice amount">
        <Toggle label="addAsExpenses" checked={!!s.addAsExpenses} onChange={(v) => set('addAsExpenses', v)} />
      </Row>
      <Row label="Starting with" hint="The first month whose costs are added">
        <MonthPicker className="!w-44" value={s.fromMonth} onChange={(v) => set('fromMonth', v)} />
      </Row>
      <Row label="Vercel" hint="Billed in dollars: enter roughly what reaches your card">{amount('vercelMonthly', 'a month')}</Row>
      <Row label="Railway" hint="Billed in dollars, varies with use">{amount('railwayMonthly', 'a month')}</Row>
      <Row label="Zoho Books" hint="Leave empty once cancelled">{amount('zohoMonthly', 'a month')}</Row>
      <Row label="Domain inkatelier.in">
        {amount('domainYearly', 'a year')}
        <Select className="!w-36" value={s.domainRenewMonth ?? ''} onChange={(e) => set('domainRenewMonth', e.target.value)} aria-label="Renews in">
          <option value="">Renews in…</option>
          {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </Select>
      </Row>
      <div className="flex flex-wrap gap-2 px-4 py-3">
        <Button type="button" busy={busy === 'save'} onClick={save}>Save</Button>
        <Button type="button" variant="secondary" busy={busy === 'add'} onClick={addNow}>Add last month now</Button>
      </div>
    </Card>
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
      setS(await api.put('/concierge/settings', { webEnabled: s.webEnabled, whatsappEnabled: s.whatsappEnabled, webChatButton: s.webChatButton, onlineBooking: s.onlineBooking, assistantName: s.assistantName, knowledge: s.knowledge, dailyTurnLimit: Number(s.dailyTurnLimit), model: s.model }));
      setSaved(true);
    } catch (err) { setError(err); }
  };
  return (
    <Panel title="Chat assistant">
      <form onSubmit={save} className="space-y-3">
        <ErrorBox error={error} />
        {saved && <Notice>Saved. The assistant uses these from its next reply.</Notice>}
        <Card title="On the website" hint="The website picks up a change within a minute.">
          <Row label='Show the "Chat with us" button' hint="Off: no chat anywhere on the site"><Toggle label="Chat button" checked={s.webChatButton} onChange={(v) => setS({ ...s, webChatButton: v })} /></Row>
          <Row label="Clients can book appointments themselves" hint="Off: the Book page says to call or WhatsApp, and the assistant can't book, move or cancel"><Toggle label="Online booking" checked={s.onlineBooking} onChange={(v) => setS({ ...s, onlineBooking: v })} /></Row>
        </Card>
        <Card title="The assistant answers">
          <Row label="Website chats"><Toggle label="Answer website chats" checked={s.webEnabled} onChange={(v) => setS({ ...s, webEnabled: v })} /></Row>
          <Row label="WhatsApp messages"><Toggle label="Answer WhatsApp messages" checked={s.whatsappEnabled} onChange={(v) => setS({ ...s, whatsappEnabled: v })} /></Row>
        </Card>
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

function FollowUpSettings() {
  const [s, setS] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  useEffect(() => { api.get('/retention/settings').then(setS).catch(setError); }, []);
  if (!s) return <ErrorBox error={error} />;
  const save = async (e) => {
    e.preventDefault();
    try {
      const { enabled, lapsedDays, pmuRefreshMonths, callList, minGapDays } = s;
      setS(await api.put('/retention/settings', { enabled, callList, lapsedDays: Number(lapsedDays), pmuRefreshMonths: Number(pmuRefreshMonths), minGapDays: Number(minGapDays) }));
      setNotice('Saved.');
    } catch (err) { setError(err); }
  };
  const on = (key) => <Toggle label={key} checked={!!s[key]} onChange={(v) => setS({ ...s, [key]: v })} />;
  const num = (key, props) => <Num value={s[key]} onChange={(e) => setS({ ...s, [key]: e.target.value })} {...props} />;
  return (
    <Panel title="Follow-ups" actions={<span className="flex items-center gap-2 text-sm">{s.enabled ? 'On' : 'Off'}{on('enabled')}</span>}>
      <form onSubmit={save} className="space-y-4">
        <ErrorBox error={error} />
        {notice && <Notice>{notice}</Notice>}
        <p className="text-sm text-white/60">Each morning the Follow-ups tab lists clients worth getting back in touch with. Offers only go to clients who agreed to WhatsApp; the rest are listed as calls.</p>
        <Card title="Who to contact">
          <Row label="Clients not seen for">{num('lapsedDays', { after: 'days', min: 60, max: 720 })}</Row>
          <Row label="PMU colour refresh after">{num('pmuRefreshMonths', { after: 'months', min: 6, max: 24 })}</Row>
          <Row label="Gap between offers to one client">{num('minGapDays', { after: 'days', min: 7, max: 180 })}</Row>
          <Row label="Suggest calls" hint="For clients without WhatsApp consent">{on('callList')}</Row>
        </Card>
        <p className="text-sm text-white/50">Whether offers go out without asking you is under <b className="text-white/80">WhatsApp messages</b>. Birthday messages are in <b className="text-white/80">Promotions</b>.</p>
        <div className="flex justify-end"><Button type="submit">Save follow-up settings</Button></div>
      </form>
    </Panel>
  );
}
