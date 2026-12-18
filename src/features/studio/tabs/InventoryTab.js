import React, { useCallback, useEffect, useState } from 'react';
import { api, day, rupees } from '../api';
import { Badge, Button, DataTable, ErrorBox, Input, Label, Notice, Panel, Select, Stat } from '../components/ui';
import PhotoPicker from '../components/PhotoPicker';
import ItemSearch from '../components/ItemSearch';

const CATEGORY = { jewelry: 'Jewelry', needle: 'Needles', ink: 'Ink', pmu_pigment: 'PMU pigment', consumable: 'Consumables', aftercare: 'Aftercare' };
const REASON = { receipt: 'Delivery', sale: 'Sold', service_use: 'Used in service', adjustment: 'Adjustment', wastage: 'Wastage', return: 'Return', count: 'Count correction', cancellation: 'Invoice cancelled' };
const PO_TONE = { draft: 'warn', approved: 'info', sent: 'info', partially_received: 'info', received: 'ok', cancelled: 'neutral' };

const qty = (v) => Number(v).toLocaleString('en-IN', { maximumFractionDigits: 3 });

export default function InventoryTab({ role }) {
  const canManage = role === 'admin' || role === 'manager';
  const [products, setProducts] = useState([]);
  const [alerts, setAlerts] = useState(null);
  const [orders, setOrders] = useState([]);
  const [selected, setSelected] = useState(null);
  const [find, setFind] = useState('');
  const [show, setShow] = useState('all'); // all | low | out
  const [type, setType] = useState('');
  const [lowAt, setLowAt] = useState(null); // studio's "low at N or fewer" (owner/manager can change)
  useEffect(() => { if (canManage) api.get('/inventory/bill-settings').then((s) => setLowAt(s.lowStockAt)).catch(() => {}); }, [canManage]);
  const saveLowAt = async (v) => {
    const n = Math.max(0, Math.round(Number(v) || 0));
    try { setLowAt((await api.put('/inventory/bill-settings', { lowStockAt: n })).lowStockAt); load(); } catch (e) { setError(e); }
  };
  const [page, setPage] = useState(1);
  const PER_PAGE = 10;
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      const [p, a] = await Promise.all([api.get('/inventory/products'), api.get('/inventory/alerts')]);
      setProducts(p);
      setAlerts(a);
      if (canManage) setOrders(await api.get('/inventory/purchase-orders'));
    } catch (e) {
      setError(e);
    }
  }, [canManage]);
  useEffect(() => { load(); }, [load]);

  const words = find.toLowerCase().split(/\s+/).filter(Boolean);
  const SHOW = { all: ['All', () => true], low: ['Low stock', (p) => p.low], out: ['Out of stock', (p) => Number(p.available) <= 0] };
  const ofType = products.filter((p) => !type || p.category === type);
  const shownStock = ofType.filter((p) => SHOW[show][1](p) && words.every((w) => `${p.name} ${p.sku}`.toLowerCase().includes(w)));
  const stockPages = Math.max(1, Math.ceil(shownStock.length / PER_PAGE));
  const stockPage = Math.min(page, stockPages);

  return (
    <div className="space-y-6">
      <ErrorBox error={error} />
      {alerts && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-white">
          <Stat label="Stock items" value={products.length} />
          <Stat label="Low stock" value={alerts.lowStock.length} tone={alerts.lowStock.length ? 'warn' : undefined} />
          <Stat label="Lots expiring in 60 days" value={alerts.expiring.length} tone={alerts.expiring.length ? 'warn' : undefined} />
          <Stat label="Need a recount" value={alerts.negativeStock.length} tone={alerts.negativeStock.length ? 'danger' : undefined} />
        </div>
      )}

      {alerts?.expiring?.length > 0 && (
        <Panel title="Expiring soon">
          <DataTable
            rows={alerts.expiring}
            columns={[
              { key: 'product', label: 'Item', render: (r) => r.product.name },
              { key: 'lotNo', label: 'Lot' },
              { key: 'expiry', label: 'Expires', render: (r) => (r.expired ? <Badge tone="danger">Expired {day(r.expiry)}</Badge> : day(r.expiry)) },
              { key: 'balance', label: 'Left', right: true, render: (r) => qty(r.balance) },
            ]}
          />
        </Panel>
      )}

      <Panel title="Stock" actions={
        <Input className="!w-64" value={find} onChange={(e) => { setFind(e.target.value); setPage(1); }} placeholder="Search name or code" aria-label="Search stock" />
      }>
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Show">
            {Object.entries(SHOW).map(([k, [label, fn]]) => (
              <button key={k} type="button" aria-pressed={show === k} onClick={() => { setShow(k); setPage(1); }}
                className={`px-3 py-1.5 rounded-lg text-sm border ${show === k ? 'bg-white text-black border-white' : 'bg-white/5 border-white/15 hover:bg-white/15'}`}>
                {label} ({ofType.filter(fn).length})
              </button>
            ))}
          </div>
          <Select className="!w-40 !py-1.5 text-sm" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} aria-label="Type">
            <option value="">All types</option>
            {Object.entries(CATEGORY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          {canManage && lowAt != null && (
            <label className="ml-auto flex items-center gap-2 text-sm text-white/70" title="Items with their own reorder level use that instead (set it on the item)">
              Low means
              <Input type="number" min="0" className="!w-20 !py-1" defaultValue={lowAt} key={lowAt} onBlur={(e) => Number(e.target.value) !== lowAt && saveLowAt(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} aria-label="Low stock at" />
              or fewer left
            </label>
          )}
        </div>
        <DataTable
          rows={shownStock.slice((stockPage - 1) * PER_PAGE, stockPage * PER_PAGE)}
          onRowClick={(r) => setSelected(selected === r.id ? null : r.id)}
          expandedId={selected}
          renderExpanded={(r) => <ProductDetail key={r.id} id={r.id} inline canManage={canManage} onClose={() => setSelected(null)} onChanged={load} />}
          empty={find || show !== 'all' || type ? "No items match." : "No stock items yet. Upload a bill under Supplier bills, or record a delivery below."}
          columns={[
            {
              key: 'name', label: 'Item', render: (r) => (
                <div className="flex items-center gap-3">
                  {r.imageUrl ? <img src={r.imageUrl} alt="" loading="lazy" className="w-10 h-10 object-contain rounded-md bg-white shrink-0" /> : <div className="w-10 h-10 rounded-md bg-white/5 shrink-0" aria-hidden="true" />}
                  <div><div>{r.name}</div><div className="text-xs text-white/50 font-mono">{r.sku}</div></div>
                </div>
              ),
            },
            { key: 'category', label: 'Type', render: (r) => CATEGORY[r.category] },
            { key: 'onHand', label: 'On hand', right: true, render: (r) => qty(r.onHand) },
            { key: 'reserved', label: 'Held', right: true, render: (r) => (Number(r.reserved) ? qty(r.reserved) : '') },
            { key: 'available', label: 'Available', right: true, render: (r) => qty(r.available) },
            {
              key: 'status', label: '', render: (r) =>
                Number(r.onHand) < 0 ? <Badge tone="danger">Recount</Badge> : Number(r.available) <= 0 ? <Badge tone="danger">Out</Badge> : r.low ? <Badge tone="warn">Low</Badge> : null,
            },
          ]}
        />
        {shownStock.length > PER_PAGE && (
          <div className="flex items-center gap-2 text-sm text-white/70 mt-3">
            <span>{shownStock.length} items</span>
            <Button variant="secondary" disabled={stockPage <= 1} onClick={() => setPage(stockPage - 1)} aria-label="Previous page">‹</Button>
            <span>Page {stockPage} of {stockPages}</span>
            <Button variant="secondary" disabled={stockPage >= stockPages} onClick={() => setPage(stockPage + 1)} aria-label="Next page">›</Button>
          </div>
        )}
      </Panel>

      {canManage && <StockReview onRan={load} />}


      <ReceiveDelivery products={products} orders={orders} onDone={load} canManage={canManage} isOwner={role === 'admin'} />

      {canManage && <PurchaseOrders orders={orders} isOwner={role === 'admin'} onChanged={load} />}
    </div>
  );
}

function ProductDetail({ id, canManage, onClose, onChanged, inline }) {
  const [product, setProduct] = useState(null);
  const [movements, setMovements] = useState([]);
  const [count, setCount] = useState({ countedQty: '', lotId: '' });
  const [adjust, setAdjust] = useState({ quantity: '', reason: 'wastage', note: '', lotId: '' });
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const load = useCallback(() => {
    api.get(`/inventory/products/${id}`).then(setProduct).catch(setError);
    api.get(`/inventory/products/${id}/movements`).then(setMovements).catch(setError);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const submitCount = async (e) => {
    e.preventDefault();
    try {
      const r = await api.post(`/inventory/products/${id}/count`, { countedQty: Number(count.countedQty), ...(count.lotId ? { lotId: Number(count.lotId) } : {}) });
      setNotice(Number(r.difference) === 0 ? 'Count matches the records.' : `Recorded. Difference: ${qty(r.difference)}.`);
      setCount({ countedQty: '', lotId: '' });
      load(); onChanged();
    } catch (err) { setError(err); }
  };
  const submitAdjust = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/inventory/products/${id}/adjustments`, {
        quantity: Number(adjust.quantity), reason: adjust.reason, note: adjust.note, ...(adjust.lotId ? { lotId: Number(adjust.lotId) } : {}),
      });
      setNotice('Adjustment recorded.');
      setAdjust({ quantity: '', reason: 'wastage', note: '', lotId: '' });
      load(); onChanged();
    } catch (err) { setError(err); }
  };

  if (!product) return null;
  const lotSelect = (value, onChange) =>
    product.trackLots && (
      <Label label="Lot">
        <Select value={value} onChange={(e) => onChange(e.target.value)} required>
          <option value="">Choose a lot…</option>
          {product.lots.map((l) => <option key={l.id} value={l.id}>{l.lotNo}{l.expiry ? ` · exp ${day(l.expiry)}` : ''} · {qty(l.balance)} left</option>)}
        </Select>
      </Label>
    );

  const close = <Button variant="secondary" onClick={onClose}>Close</Button>;
  const content = (
      <div className="space-y-5">
        <ErrorBox error={error} />
        {notice && <Notice>{notice}</Notice>}
        <div className="flex items-center gap-4">
          <PhotoPicker
            imageUrl={product.imageUrl} alt={product.name} size="w-24 h-24" disabled={!canManage}
            uploadPath={`/inventory/products/${product.id}/photo`}
            onUploaded={(url) => { setProduct({ ...product, imageUrl: url }); onChanged(); }}
          />
          <div className="text-sm text-white/60 space-y-2">
            <div>{product.sku}{product.supplier ? ` · ${product.supplier.name}` : ''}</div>
            {canManage && (
              <label className="flex items-center gap-2">
                Low at
                <Input type="number" min="0" className="!w-20 !py-1" defaultValue={Number(product.reorderPoint) || ''} placeholder="–" aria-label="Reorder level"
                  onBlur={async (e) => {
                    const v = Math.max(0, Number(e.target.value) || 0);
                    if (v === Number(product.reorderPoint)) return;
                    try { await api.patch(`/inventory/products/${id}`, { reorderPoint: v }); setNotice(v ? `Shows as low at ${v} or fewer.` : 'Uses the studio\'s low stock level.'); load(); onChanged(); } catch (err) { setError(err); }
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
                <span className="text-xs">or fewer (empty = studio level). When set, a reorder is drafted for you to approve when it runs low.</span>
              </label>
            )}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Stat label="On hand" value={qty(product.onHand)} />
          <Stat label="Held for clients" value={qty(product.reserved)} />
          <Stat label="Available" value={qty(product.available)} />
        </div>
        {product.trackLots && (
          <DataTable
            rows={product.lots}
            columns={[
              { key: 'lotNo', label: 'Lot' },
              { key: 'expiry', label: 'Expires', render: (r) => day(r.expiry) },
              { key: 'balance', label: 'Left', right: true, render: (r) => qty(r.balance) },
            ]}
          />
        )}
        <div className="grid md:grid-cols-2 gap-4">
          <form onSubmit={submitCount} className="space-y-2 bg-black/20 rounded-lg p-3">
            <h3 className="font-semibold">Shelf count</h3>
            {lotSelect(count.lotId, (v) => setCount({ ...count, lotId: v }))}
            <Label label="Counted on the shelf"><Input type="number" min="0" step="1" value={count.countedQty} onChange={(e) => setCount({ ...count, countedQty: e.target.value })} required /></Label>
            <Button type="submit">Save count</Button>
          </form>
          {canManage && (
            <form onSubmit={submitAdjust} className="space-y-2 bg-black/20 rounded-lg p-3">
              <h3 className="font-semibold">Adjust stock</h3>
              {lotSelect(adjust.lotId, (v) => setAdjust({ ...adjust, lotId: v }))}
              <div className="grid grid-cols-2 gap-2">
                <Label label="Change (−1 removes one)"><Input type="number" step="1" value={adjust.quantity} onChange={(e) => setAdjust({ ...adjust, quantity: e.target.value })} required /></Label>
                <Label label="Reason">
                  <Select value={adjust.reason} onChange={(e) => setAdjust({ ...adjust, reason: e.target.value })}>
                    <option value="wastage">Wastage</option><option value="adjustment">Adjustment</option><option value="return">Return</option>
                  </Select>
                </Label>
              </div>
              <Label label="Note"><Input value={adjust.note} onChange={(e) => setAdjust({ ...adjust, note: e.target.value })} required minLength={3} placeholder="What happened?" /></Label>
              <Button type="submit">Record adjustment</Button>
            </form>
          )}
        </div>
        <div>
          <h3 className="font-semibold mb-2">History</h3>
          <DataTable
            rows={movements.slice(0, 30)}
            columns={[
              { key: 'createdAt', label: 'When', render: (r) => new Date(r.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) },
              { key: 'reason', label: 'What', render: (r) => REASON[r.reason] || r.reason },
              { key: 'lot', label: 'Lot', render: (r) => r.lot?.lotNo || '' },
              { key: 'quantity', label: 'Change', right: true, render: (r) => <span className={Number(r.quantity) < 0 ? 'text-rose-200' : 'text-emerald-200'}>{Number(r.quantity) > 0 ? '+' : ''}{qty(r.quantity)}</span> },
              { key: 'note', label: 'Note', render: (r) => <span className="text-white/60">{r.note || (r.refType === 'invoice' ? `Invoice #${r.refId}` : '')}</span> },
            ]}
          />
        </div>
      </div>
  );
  // Opened under its row in the list (inline), or as its own panel.
  return inline ? (
    <div className="rounded-xl border border-white/15 bg-black/30 p-4 cursor-default" onClick={(e) => e.stopPropagation()}>
      <div className="flex justify-end mb-2">{close}</div>
      {content}
    </div>
  ) : (
    <Panel title={product.name} actions={close}>{content}</Panel>
  );
}

const UNITS = ['pcs', 'pair', 'box', 'pack', 'bottle', 'ml', 'roll'];

/** A short form to add an item that isn't in stock yet, right where it's needed. */
function NewItemForm({ name, isOwner, onCreated, onCancel }) {
  const [f, setF] = useState({ name, category: 'consumable', unit: 'pcs', trackLots: false, sell: false, clientPrice: '', taxRateId: '', hsn: '' });
  const [rates, setRates] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { if (isOwner) api.get('/settings/tax-rates').then((r) => setRates(r.filter((x) => x.active))).catch(() => {}); }, [isOwner]);
  const setCategory = (category) => setF({ ...f, category, trackLots: ['needle', 'ink', 'pmu_pigment'].includes(category), hsn: f.hsn || (category === 'jewelry' ? '7117' : '') });
  const save = async () => {
    setBusy(true); setError(null);
    try {
      const p = await api.post('/inventory/products/quick', {
        name: f.name, category: f.category, unit: f.unit, trackLots: f.trackLots,
        ...(f.sell ? { clientPrice: Number(f.clientPrice), taxRateId: Number(f.taxRateId) || undefined, hsn: f.hsn } : {}),
      });
      onCreated(p);
    } catch (e) { setError(e); } finally { setBusy(false); }
  };
  return (
    <div className="rounded-xl border border-white/15 bg-black/30 p-3 space-y-3">
      <p className="text-sm font-semibold">New stock item</p>
      <ErrorBox error={error} />
      <div className="flex flex-wrap gap-3 items-end">
        <Label label="Name" className="flex-1 min-w-[14rem]"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Label>
        <Label label="Type">
          <Select className="!w-40" value={f.category} onChange={(e) => setCategory(e.target.value)}>
            {Object.entries(CATEGORY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Label>
        <Label label="Counted in">
          <Select className="!w-28" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })}>
            {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
          </Select>
        </Label>
        <label className="flex items-center gap-2 text-sm pb-2"><input type="checkbox" checked={f.trackLots} onChange={(e) => setF({ ...f, trackLots: e.target.checked })} /> Track lot no. and expiry</label>
      </div>
      {isOwner && (
        <div className="flex flex-wrap gap-3 items-end">
          <label className="flex items-center gap-2 text-sm pb-2"><input type="checkbox" checked={f.sell} onChange={(e) => setF({ ...f, sell: e.target.checked })} /> Also sell to clients</label>
          {f.sell && (
            <>
              <Label label="Client price ₹"><Input type="number" min="1" className="!w-28" value={f.clientPrice} onChange={(e) => setF({ ...f, clientPrice: e.target.value })} /></Label>
              <Label label="GST">
                <Select className="!w-36" value={f.taxRateId} onChange={(e) => setF({ ...f, taxRateId: e.target.value })}>
                  <option value="">Choose…</option>
                  {rates.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </Select>
              </Label>
              <Label label="HSN"><Input className="!w-28" value={f.hsn} onChange={(e) => setF({ ...f, hsn: e.target.value.replace(/\D/g, '').slice(0, 8) })} /></Label>
            </>
          )}
        </div>
      )}
      <div className="flex gap-2">
        <Button busy={busy} disabled={busy || f.name.trim().length < 2} onClick={save}>Add item</Button>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  );
}

function ReceiveDelivery({ products, orders, onDone, canManage, isOwner }) {
  const [adding, setAdding] = useState(null); // { line, name } while adding a new item
  const [extra, setExtra] = useState([]); // items just added, until the stock list reloads
  const blank = { productId: '', quantity: '', lotNo: '', expiry: '', unitCost: '' };
  const [lines, setLines] = useState([blank]);
  const [poId, setPoId] = useState('');
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const openOrders = orders.filter((o) => ['approved', 'sent', 'partially_received'].includes(o.status));

  const pickOrder = (id) => {
    setPoId(id);
    const po = orders.find((o) => String(o.id) === String(id));
    if (po) setLines(po.lines.map((l) => ({ ...blank, productId: String(l.productId), quantity: String(Math.max(0, Number(l.quantity) - Number(l.receivedQty))) })));
  };

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    if (lines.some((l) => !l.productId && (l.quantity || l.lotNo || l.unitCost))) { setError(new Error('Choose the item for each line (type part of its name or code).')); return; }
    if (!lines.some((l) => l.productId && Number(l.quantity) > 0)) { setError(new Error('Choose an item and enter how many arrived.')); return; }
    try {
      await api.post('/inventory/receipts', {
        ...(poId ? { purchaseOrderId: Number(poId) } : {}),
        lines: lines.filter((l) => l.productId && Number(l.quantity) > 0).map((l) => ({
          productId: Number(l.productId), quantity: Number(l.quantity),
          ...(l.lotNo ? { lotNo: l.lotNo } : {}), ...(l.expiry ? { expiry: l.expiry } : {}), ...(l.unitCost ? { unitCost: Number(l.unitCost) } : {}),
        })),
      });
      setNotice('Delivery recorded.');
      setLines([blank]); setPoId('');
      onDone();
    } catch (err) { setError(err); }
  };

  return (
    <Panel title="Record a delivery">
      <form onSubmit={submit} className="space-y-3">
        <ErrorBox error={error} />
        {notice && <Notice>{notice}</Notice>}
        {openOrders.length > 0 && (
          <Label label="For purchase order (optional)" className="max-w-sm">
            <Select value={poId} onChange={(e) => pickOrder(e.target.value)}>
              <option value="">Not on an order</option>
              {openOrders.map((o) => <option key={o.id} value={o.id}>{o.number} · {o.supplier.name}</option>)}
            </Select>
          </Label>
        )}
        {lines.map((l, i) => {
          const all = [...products, ...extra.filter((x) => !products.some((p) => p.id === x.id))];
          const p = all.find((x) => String(x.id) === String(l.productId));
          const set = (patch) => setLines(lines.map((x, j) => (j === i ? { ...x, ...patch } : x)));
          return (
            <React.Fragment key={i}>
            <div className="grid grid-cols-12 gap-2 items-end">
              <Label className="col-span-12 md:col-span-4" label="Item">
                <ItemSearch
                  items={all} value={l.productId} onChange={(id) => set({ productId: id })}
                  onCreate={canManage ? (name) => setAdding({ line: i, name }) : undefined}
                  createNote="Ask the owner or a manager to add it."
                />
              </Label>
              <Label className="col-span-4 md:col-span-2" label="Quantity"><Input type="number" min="1" step="1" value={l.quantity} onChange={(e) => set({ quantity: e.target.value })} required /></Label>
              <Label className="col-span-8 md:col-span-2" label={p?.trackLots ? 'Lot no.' : 'Lot no. (n/a)'}><Input value={l.lotNo} onChange={(e) => set({ lotNo: e.target.value })} required={!!p?.trackLots} disabled={p && !p.trackLots} /></Label>
              <Label className="col-span-6 md:col-span-2" label="Expiry"><Input type="date" value={l.expiry} onChange={(e) => set({ expiry: e.target.value })} disabled={p && !p.trackLots} /></Label>
              <Label className="col-span-6 md:col-span-2" label="Unit cost ₹"><Input type="number" min="0" step="0.01" value={l.unitCost} onChange={(e) => set({ unitCost: e.target.value })} /></Label>
            </div>
            {adding?.line === i && (
              <NewItemForm
                key={adding.name} name={adding.name} isOwner={isOwner}
                onCancel={() => setAdding(null)}
                onCreated={(item) => { setExtra((x) => [...x, item]); set({ productId: String(item.id) }); setAdding(null); onDone(); }}
              />
            )}
            </React.Fragment>
          );
        })}
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setLines([...lines, blank])}>Add another item</Button>
          <Button type="submit">Save delivery</Button>
        </div>
      </form>
    </Panel>
  );
}

const PO_STATUS = { draft: 'Draft: waiting for approval', approved: 'Approved', sent: 'Sent to supplier', partially_received: 'Partly received', received: 'Received', cancelled: 'Cancelled' };
const when = (d) => (d ? new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : '');

/** One purchase order in full: supplier, who raised and approved it, each item with stock now; drafts can be edited. */
function PurchaseOrderDetail({ id, onClose, onChanged }) {
  const [po, setPo] = useState(null);
  const [edit, setEdit] = useState(null); // draft lines being changed
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api.get(`/inventory/purchase-orders/${id}`).then((p) => { setPo(p); setEdit(null); }).catch(setError), [id]);
  useEffect(() => { load(); }, [load]);
  if (!po) return <div className="p-3 text-sm text-white/60">{error ? <ErrorBox error={error} /> : 'Loading…'}</div>;
  const draft = po.status === 'draft';
  const rows = edit ?? po.lines.map((l) => ({ productId: l.productId, quantity: Number(l.quantity), unitCost: l.unitCost != null ? Number(l.unitCost) : '' }));
  const setRow = (i, patch) => setEdit(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const total = rows.reduce((s, r) => s + Number(r.quantity || 0) * Number(r.unitCost || 0), 0);
  const save = async () => {
    setBusy(true); setError(null);
    try {
      await api.put(`/inventory/purchase-orders/${id}`, { lines: rows.filter((r) => Number(r.quantity) > 0).map((r) => ({ productId: r.productId, quantity: Number(r.quantity), ...(r.unitCost !== '' ? { unitCost: Number(r.unitCost) } : {}) })), notes: po.notes || undefined });
      await load(); onChanged();
    } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const s = po.supplier;
  return (
    <div className="rounded-xl border border-white/15 bg-black/30 p-4 space-y-4 cursor-default" onClick={(e) => e.stopPropagation()}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="text-sm space-y-1">
          <div><Badge tone={PO_TONE[po.status]}>{PO_STATUS[po.status] || po.status}</Badge></div>
          <div className="text-white/70">Raised {when(po.createdAt)} by {po.createdByName || 'staff'}{po.approvedAt ? ` · approved ${when(po.approvedAt)}${po.approvedByName ? ` by ${po.approvedByName}` : ''}` : ''}{po.sentAt ? ` · sent ${when(po.sentAt)}` : ''}</div>
          <div className="text-white/70">Supplier: <strong className="text-white">{s.name}</strong>{[s.phone, s.email, s.gstin && `GSTIN ${s.gstin}`].filter(Boolean).map((x) => ` · ${x}`).join('')}{s.leadTimeDays ? ` · usually ${s.leadTimeDays} days to arrive` : ''}</div>
          {po.notes && <div className="text-white/70">Why: {po.notes}</div>}
        </div>
        <Button variant="secondary" onClick={onClose}>Close</Button>
      </div>
      <ErrorBox error={error} />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-white/60 text-left">
            <tr>
              <th className="p-2" colSpan={2}>Item</th>
              <th className="p-2 text-right">In stock now</th>
              <th className="p-2 text-right">Ordered</th>
              <th className="p-2 text-right">Received</th>
              <th className="p-2 text-right">Cost each</th>
              <th className="p-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {po.lines.map((l, i) => (
              <tr key={l.id} className="border-t border-white/10">
                <td className="p-2 w-12">{l.product.imageUrl ? <img src={l.product.imageUrl} alt="" className="w-10 h-10 object-contain rounded bg-white" /> : <div className="w-10 h-10 rounded bg-white/5" />}</td>
                <td className="p-2"><div>{l.product.name}</div><div className="text-xs text-white/50 font-mono">{l.product.sku}</div></td>
                <td className="p-2 text-right tabular-nums">{qty(l.available)}{Number(l.product.reorderPoint) > 0 && <div className="text-xs text-white/50">low at {qty(l.product.reorderPoint)}</div>}</td>
                <td className="p-2 text-right tabular-nums">
                  {draft ? <Input type="number" min="0" step="1" className="!w-20 text-right" aria-label="Quantity to order" value={rows[i].quantity} onChange={(e) => setRow(i, { quantity: e.target.value })} /> : `${qty(l.quantity)} ${l.product.unit || ''}`}
                </td>
                <td className="p-2 text-right tabular-nums">{qty(l.receivedQty)}</td>
                <td className="p-2 text-right tabular-nums">
                  {draft ? <Input type="number" min="0" step="0.01" className="!w-24 text-right" aria-label="Cost each" value={rows[i].unitCost} placeholder="–" onChange={(e) => setRow(i, { unitCost: e.target.value })} /> : l.unitCost != null ? rupees(l.unitCost) : '–'}
                </td>
                <td className="p-2 text-right tabular-nums">{rows[i].unitCost !== '' ? rupees(Number(rows[i].quantity || 0) * Number(rows[i].unitCost || 0)) : '–'}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-white/15">
              <td className="p-2 text-white/60" colSpan={6}>Total {rows.some((r) => r.unitCost === '') && <span className="text-xs">(items without a cost not counted)</span>}</td>
              <td className="p-2 text-right font-semibold tabular-nums">{rupees(total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {draft && (
        <div className="flex flex-wrap items-center gap-2">
          <Button busy={busy} disabled={!edit} onClick={save}>Save changes</Button>
          {edit && <Button variant="secondary" onClick={() => setEdit(null)}>Undo</Button>}
          <span className="text-xs text-white/60">Set a quantity to 0 to take an item off the order.</span>
        </div>
      )}
      {['approved', 'sent', 'partially_received'].includes(po.status) && (
        <p className="text-sm text-white/60">When it arrives, record it under <strong>Record a delivery</strong> and choose this order: the received amounts fill in here.</p>
      )}
    </div>
  );
}

function PurchaseOrders({ orders, isOwner, onChanged }) {
  const [error, setError] = useState(null);
  const [openId, setOpenId] = useState(null);
  const act = (id, action) => api.post(`/inventory/purchase-orders/${id}/${action}`).then(onChanged).catch(setError);
  return (
    <Panel title="Purchase orders">
      <ErrorBox error={error} />
      <DataTable
        rows={orders}
        onRowClick={(r) => setOpenId(openId === r.id ? null : r.id)}
        expandedId={openId}
        renderExpanded={(r) => <PurchaseOrderDetail key={r.id} id={r.id} onClose={() => setOpenId(null)} onChanged={onChanged} />}
        empty="No purchase orders. Low stock creates a draft here automatically."
        columns={[
          { key: 'number', label: 'Order', render: (r) => <span className="font-mono">{r.number}</span> },
          { key: 'supplier', label: 'Supplier', render: (r) => r.supplier.name },
          { key: 'lines', label: 'Items', render: (r) => r.lines.map((l) => `${l.product.name} × ${qty(l.quantity)}`).join(', ') },
          { key: 'by', label: 'Created by', render: (r) => (r.createdByType === 'user' ? 'Staff' : 'Automatic') },
          { key: 'total', label: 'Total', right: true, render: (r) => { const t = r.lines.reduce((s, l) => s + Number(l.quantity) * Number(l.unitCost ?? 0), 0); return t ? rupees(t) : '–'; } },
          { key: 'status', label: 'Status', render: (r) => <Badge tone={PO_TONE[r.status]}>{r.status.replace('_', ' ')}</Badge> },
          {
            key: 'actions', label: '', render: (r) => (
              <div className="flex gap-2 justify-end" onClick={(e) => e.stopPropagation()}>
                {isOwner && r.status === 'draft' && <Button variant="success" onClick={() => act(r.id, 'approve')}>Approve</Button>}
                {r.status === 'approved' && <Button variant="secondary" onClick={() => act(r.id, 'mark-sent')}>Mark sent</Button>}
                {isOwner && ['draft', 'approved', 'sent'].includes(r.status) && <Button variant="secondary" onClick={() => act(r.id, 'cancel')}>Cancel</Button>}
              </div>
            ),
          },
        ]}
      />
    </Panel>
  );
}

/** The daily stock review: what to reorder and why, lots likely to expire, and stock missing at counts. */
function StockReview({ onRan }) {
  const [review, setReview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { api.get('/agents/inventory/latest').then(setReview).catch(setError); }, []);
  const run = async () => {
    setBusy(true);
    try { setReview(await api.post('/agents/inventory/run')); onRan(); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  return (
    <Panel title="Stock review" actions={<Button variant="secondary" busy={busy} onClick={run}>Review now</Button>}>
      <div className="space-y-4 text-sm">
        <ErrorBox error={error} />
        {!review && <p className="text-white/60">Runs every morning before the owner's summary. Click "Review now" to run it.</p>}
        {review && (
          <>
            <p className="text-white/50 text-xs">Last run {new Date(review.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}. Suggestions go into draft purchase orders below; nothing is ordered until approved.</p>
            {review.suggestions.length === 0 && <p>Stock covers the next delivery cycle. Nothing to reorder.</p>}
            {review.suggestions.length > 0 && (
              <DataTable rows={review.suggestions.map((x) => ({ ...x, id: x.productId }))} columns={[
                { key: 'name', label: 'Item' },
                { key: 'qty', label: 'Order', right: true, render: (r) => r.suggestQty },
                { key: 'why', label: 'Why', render: (r) => <span className="text-white/70">{r.reason}</span> },
                { key: 'po', label: 'Draft order', render: (r) => r.poNumber || <Badge tone="warn">No supplier set</Badge> },
              ]} />
            )}
            {review.expiryRisks.length > 0 && (
              <div>
                <h3 className="font-semibold mb-1">May expire before use</h3>
                <ul className="list-disc pl-5 space-y-0.5">{review.expiryRisks.map((r) => <li key={r.lotNo + r.productId}>{r.product}, lot {r.lotNo}: about {r.likelyLeftOver} unused by {day(r.expiry)}. Use this lot first and hold off reordering.</li>)}</ul>
              </div>
            )}
            {review.shrinkage.length > 0 && (
              <div>
                <h3 className="font-semibold mb-1">Missing at counts (last 60 days)</h3>
                <ul className="list-disc pl-5 space-y-0.5">{review.shrinkage.map((r) => <li key={r.productId}>{r.name}: {r.missing} missing against {r.used} used ({r.pct}%)</li>)}</ul>
              </div>
            )}
          </>
        )}
      </div>
    </Panel>
  );
}
