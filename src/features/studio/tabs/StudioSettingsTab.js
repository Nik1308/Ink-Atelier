import React, { useCallback, useEffect, useState } from 'react';
import { api, rupees } from '../api';
import { Badge, Button, CopyField, DataTable, ErrorBox, Input, Label, Notice, Panel, Select } from '../components/ui';

/** Owner-only setup: studio details on invoices, tax rates, catalog, stock items, supplies per service, tablets. */
export default function StudioSettingsTab() {
  return (
    <div className="space-y-6">
      <StudioDetails />
      <TaxRates />
      <Catalog />
      <StockItems />
      <Tablets />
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

function Catalog() {
  const [items, setItems] = useState([]);
  const [rates, setRates] = useState([]);
  const [products, setProducts] = useState([]);
  const blank = { kind: 'service', category: 'piercing', name: '', sacHsn: '', price: '', taxRateId: '', productId: '' };
  const [form, setForm] = useState(blank);
  const [supplyFor, setSupplyFor] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => {
    api.get('/catalog?includeInactive=true').then(setItems).catch(setError);
    api.get('/settings/tax-rates').then((r) => setRates(r.filter((x) => x.active))).catch(setError);
    api.get('/inventory/products').then(setProducts).catch(setError);
  }, []);
  useEffect(() => { load(); }, [load]);

  const add = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/catalog', {
        kind: form.kind, category: form.category, name: form.name, sacHsn: form.sacHsn, price: Number(form.price), taxRateId: Number(form.taxRateId),
        ...(form.kind === 'product' && form.productId ? { productId: Number(form.productId) } : {}),
      });
      setForm(blank); load();
    } catch (err) { setError(err); }
  };

  return (
    <Panel title="Services and products you bill">
      <div className="space-y-3">
        <ErrorBox error={error} />
        <DataTable rows={items} columns={[
          { key: 'name', label: 'Name', render: (r) => <>{r.name}{!r.active && <span className="ml-2"><Badge>Hidden</Badge></span>}</> },
          { key: 'category', label: 'Category' },
          { key: 'sacHsn', label: 'SAC/HSN', render: (r) => <span className="font-mono">{r.sacHsn}</span> },
          { key: 'tax', label: 'GST', render: (r) => r.currentTaxRate?.name },
          { key: 'price', label: 'Price', right: true, render: (r) => rupees(r.price) },
          { key: 'stock', label: 'Stock item', render: (r) => (r.productId ? products.find((p) => p.id === r.productId)?.sku : '') },
          {
            key: 'a', label: '', render: (r) => (
              <div className="flex gap-2 justify-end">
                {r.kind === 'service' && <Button variant="secondary" onClick={() => setSupplyFor(r)}>Supplies</Button>}
                <Button variant="secondary" onClick={() => api.patch(`/catalog/${r.id}`, { active: !r.active }).then(load).catch(setError)}>{r.active ? 'Hide' : 'Show'}</Button>
              </div>
            ),
          },
        ]} />
        {supplyFor && <Supplies item={supplyFor} products={products} onClose={() => setSupplyFor(null)} />}
        <form onSubmit={add} className="grid md:grid-cols-4 gap-3 items-end bg-black/20 rounded-lg p-3">
          <Label label="Type"><Select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}><option value="service">Service</option><option value="product">Product</option></Select></Label>
          <Label label="Category"><Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{['tattoo', 'piercing', 'pmu', 'jewelry', 'aftercare', 'other'].map((c) => <option key={c}>{c}</option>)}</Select></Label>
          <Label label="Name"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Label>
          <Label label="SAC / HSN code"><Input value={form.sacHsn} onChange={(e) => setForm({ ...form, sacHsn: e.target.value })} required pattern="[0-9]{4,8}" /></Label>
          <Label label="Price ₹"><Input type="number" min="0" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} required /></Label>
          <Label label="GST rate"><Select value={form.taxRateId} onChange={(e) => setForm({ ...form, taxRateId: e.target.value })} required><option value="">Choose…</option>{rates.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></Label>
          {form.kind === 'product' && (
            <Label label="Deduct from stock item"><Select value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })}><option value="">None</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Label>
          )}
          <Button type="submit">Add to catalog</Button>
        </form>
      </div>
    </Panel>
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
    try { await api.post('/inventory/suppliers', { name: supplier }); setSupplier(''); load(); } catch (err) { setError(err); }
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
          <Button type="submit" variant="secondary">Add supplier</Button>
        </form>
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
