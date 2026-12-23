import React, { useCallback, useEffect, useState } from 'react';
import { api, day, refreshCounts, rupees } from '../api';
import { Badge, Button, Check, DataTable, Drawer, ErrorBox, Input, Label, MoreMenu, Notice, Panel, Pills, SectionTabs, Select, Stat, Pager, usePaged } from '../components/ui';
import PhotoPicker from '../components/PhotoPicker';
import ItemSearch from '../components/ItemSearch';
import { DatePicker } from '../components/DatePicker';
import PhotoImport from '../components/PhotoImport';

const CATEGORY = { jewelry: 'Jewelry', needle: 'Needles', ink: 'Ink', pmu_pigment: 'PMU pigment', consumable: 'Consumables', aftercare: 'Aftercare' };
const REASON = { receipt: 'Delivery', sale: 'Sold', service_use: 'Used in service', adjustment: 'Adjustment', wastage: 'Wastage', return: 'Return', count: 'Count correction', cancellation: 'Invoice cancelled' };
const PO_TONE = { draft: 'warn', approved: 'info', sent: 'info', partially_received: 'info', received: 'ok', cancelled: 'neutral' };

const qty = (v) => Number(v).toLocaleString('en-IN', { maximumFractionDigits: 3 });

export default function InventoryTab({ role }) {
  const canManage = role === 'admin' || role === 'manager';
  const [products, setProducts] = useState([]);
  const [gone, setGone] = useState([]); // discontinued items
  const [alerts, setAlerts] = useState(null);
  const [orders, setOrders] = useState([]);
  const [selected, setSelected] = useState(null);
  const [find, setFind] = useState('');
  const [show, setShow] = useState('all'); // all | low | out
  const [newItem, setNewItem] = useState(false);
  const [fromPhotos, setFromPhotos] = useState(false);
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
  const [section, setSection] = useState('stock');

  const load = useCallback(async () => {
    try {
      const [p, a, d] = await Promise.all([api.get('/inventory/products'), api.get('/inventory/alerts'), api.get('/inventory/products?status=discontinued')]);
      setProducts(p);
      setGone(d);
      setAlerts(a);
      if (canManage) { setOrders(await api.get('/inventory/purchase-orders')); refreshCounts(); }
    } catch (e) {
      setError(e);
    }
  }, [canManage]);
  useEffect(() => { load(); }, [load]);

  const words = find.toLowerCase().split(/\s+/).filter(Boolean);
  // Each item's soonest-expiring lot (expiring within 60 days or already expired, with stock left).
  const expiringBy = new Map();
  for (const l of alerts?.expiring ?? []) {
    const had = expiringBy.get(l.productId ?? l.product?.id);
    if (!had || l.expiry < had.expiry) expiringBy.set(l.productId ?? l.product?.id, l);
  }
  const SHOW = { all: ['All', () => true], low: ['Low stock', (p) => p.low], out: ['Out of stock', (p) => Number(p.available) <= 0], expiring: ['Expiring soon', (p) => expiringBy.has(p.id)], discontinued: ['Discontinued', () => true] };
  const ofType = (show === 'discontinued' ? gone : products).filter((p) => !type || p.category === type);
  const pillCount = (k, fn) => (k === 'discontinued' ? gone : products).filter((p) => (!type || p.category === type) && fn(p)).length;
  const shownStock = ofType.filter((p) => SHOW[show][1](p) && words.every((w) => `${p.name} ${p.sku}`.toLowerCase().includes(w)));
  const stockPages = Math.max(1, Math.ceil(shownStock.length / PER_PAGE));
  const stockPage = Math.min(page, stockPages);

  const draftOrders = orders.filter((o) => o.status === 'draft').length;
  return (
    <div className="space-y-4">
      <SectionTabs label="Stock sections" value={section} onChange={setSection}
        items={[['stock', 'Stock'], ['delivery', 'Record a delivery'], ...(canManage ? [['orders', 'Orders', draftOrders]] : [])]} />
      <ErrorBox error={error} />
      {section === 'stock' && alerts && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-white">
          <Stat label="Stock items" value={products.length} />
          <Stat label="Low stock" value={alerts.lowStock.length} tone={alerts.lowStock.length ? 'warn' : undefined} />
          <Stat label="Lots expiring in 60 days" value={alerts.expiring.length} tone={alerts.expiring.length ? 'warn' : undefined} />
          <Stat label="Need a recount" value={alerts.negativeStock.length} tone={alerts.negativeStock.length ? 'danger' : undefined} />
        </div>
      )}

      {section === 'stock' && <Panel title="Stock" actions={
        <div className="flex flex-wrap gap-2">
          <Input className="!w-64" value={find} onChange={(e) => { setFind(e.target.value); setPage(1); }} placeholder="Search name or code" aria-label="Search stock" />
          {canManage && <Button variant="secondary" onClick={() => setFromPhotos(true)}>Add from photos</Button>}
          {canManage && !newItem && <Button variant="secondary" onClick={() => setNewItem(true)}>+ New item</Button>}
        </div>
      }>
        {newItem && (
          <div className="mb-3">
            <NewItemForm name={find} isOwner={role === 'admin'} onCancel={() => setNewItem(false)} onCreated={(item) => { setNewItem(false); setFind(item.name); setPage(1); load(); }} />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <Pills label="Show" value={show} onChange={(k) => { setShow(k); setPage(1); }} items={Object.entries(SHOW).map(([k, [label, fn]]) => [k, label, pillCount(k, fn)])} />
          <Select className="!w-40 text-sm" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} aria-label="Type">
            <option value="">All types</option>
            {Object.entries(CATEGORY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          {canManage && lowAt != null && (
            <label className="ml-auto flex items-center gap-2 text-sm text-white/70" title="Items with their own reorder level use that instead (set it on the item)">
              Low means
              <Input type="number" min="0" className="!w-20" defaultValue={lowAt} key={lowAt} onBlur={(e) => Number(e.target.value) !== lowAt && saveLowAt(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} aria-label="Low stock at" />
              or fewer left
            </label>
          )}
        </div>
        <DataTable
          rows={shownStock.slice((stockPage - 1) * PER_PAGE, stockPage * PER_PAGE)}
          onRowClick={(r) => setSelected(r.id)}
          empty={show === 'discontinued' && !find && !type ? 'No discontinued items. Discontinue an item from its details when you stop stocking it.' : find || show !== 'all' || type ? 'No items match.' : 'No stock items yet. Upload a bill under Supplier bills, or record a delivery below.'}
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
                <div className="flex flex-wrap gap-1 justify-end">
                  {!r.active && <Badge>Discontinued{r.discontinuedAt ? ` ${day(r.discontinuedAt).replace(/ \d{4}$/, '')}` : ''}</Badge>}
                  {!r.active ? null : Number(r.onHand) < 0 ? <Badge tone="danger">Recount</Badge> : Number(r.available) <= 0 ? <Badge tone="danger">Out</Badge> : r.low ? <Badge tone="warn">Low</Badge> : null}
                  {expiringBy.has(r.id) && (expiringBy.get(r.id).expired
                    ? <Badge tone="danger">Expired lot</Badge>
                    : <Badge tone="warn">Expires {day(expiringBy.get(r.id).expiry).replace(/ \d{4}$/, '')}</Badge>)}
                </div>,
            },
          ]}
        />
        <Pager page={stockPage} pages={stockPages} total={shownStock.length} pageSize={PER_PAGE} onPage={setPage} />
      </Panel>}

      {fromPhotos && (
        <Drawer title="Add stock from photos" width="max-w-4xl" onClose={() => { setFromPhotos(false); load(); }}>
          <PhotoImport isOwner={role === 'admin'} onDone={load} />
        </Drawer>
      )}

      {selected && (() => {
        const row = [...products, ...gone].find((p) => p.id === selected);
        return (
          <Drawer title={row?.name || 'Stock item'} onClose={() => setSelected(null)}>
            <ProductDetail key={selected} id={selected} drawer canManage={canManage} isOwner={role === 'admin'} onClose={() => setSelected(null)} onChanged={load} />
          </Drawer>
        );
      })()}

      {section === 'delivery' && <ReceiveDelivery products={products} orders={orders} onDone={load} canManage={canManage} isOwner={role === 'admin'} />}

      {section === 'orders' && canManage && <StockReview onRan={load} />}
      {section === 'orders' && canManage && <PurchaseOrders orders={orders} products={products} isOwner={role === 'admin'} onChanged={load} />}
    </div>
  );
}

/**
 * Stop stocking an item (or bring it back). Discontinued: off the stock list, never low or reordered, off draft
 * orders; its stock, lots and history stay, and what's left can still be sold unless it's hidden from billing too.
 */
function Discontinue({ product, onDone, onError, open: openProp, onCancel }) {
  const [openOwn, setOpenOwn] = useState(false);
  const open = openProp ?? openOwn;
  const setOpen = (v) => { if (openProp !== undefined) { if (!v) onCancel?.(); } else setOpenOwn(v); };
  const [reason, setReason] = useState('');
  const [stopSelling, setStopSelling] = useState(Number(product.onHand) <= 0);
  const [startSelling, setStartSelling] = useState(true);
  const [busy, setBusy] = useState(false);
  const sold = product.soldAs;
  const run = async (fn) => { setBusy(true); try { await fn(); } catch (e) { onError(e); } finally { setBusy(false); } };

  if (!product.active) {
    return (
      <div className="rounded-xl border border-white/15 bg-white/5 px-4 py-3 flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 text-sm">
          <div className="font-semibold">Discontinued{product.discontinuedAt ? ` on ${day(product.discontinuedAt)}` : ''}</div>
          <div className="text-white/60">{product.discontinuedReason || 'Not stocked any more: not reordered and not in the stock list.'}{Number(product.onHand) > 0 ? ` ${qty(product.onHand)} still on the shelf.` : ''}</div>
        </div>
        {sold && !sold.active && <Check checked={startSelling} onChange={setStartSelling} label="Put back on sale in billing" />}
        <Button variant="secondary" busy={busy} onClick={() => run(async () => {
          await api.post(`/inventory/products/${product.id}/restore`, { startSelling: !!(sold && !sold.active && startSelling) });
          onDone('Back in stock. Reorder rules apply again.');
        })}>Bring back</Button>
      </div>
    );
  }
  if (!open) {
    return (
      <div className="flex justify-end -mb-2">
        <button type="button" className="text-sm text-white/60 hover:text-white underline" onClick={() => setOpen(true)}>Discontinue this item</button>
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-amber-300/30 bg-amber-400/10 p-4 space-y-3">
      <div>
        <div className="font-semibold">Discontinue {product.name}?</div>
        <p className="text-sm text-white/70 mt-1">It leaves the stock list and is never reordered or flagged low; it comes off draft purchase orders. Its stock, lots and history stay, and you can bring it back any time.</p>
      </div>
      <Label label="Why (optional)"><Input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Supplier stopped making it, replaced by a new style" /></Label>
      {sold && sold.active && (
        <Check checked={stopSelling} onChange={setStopSelling} label="Also stop selling it now"
          hint={Number(product.onHand) > 0 ? `${qty(product.onHand)} left on the shelf: leave this off to sell what's left.` : 'None left to sell.'} />
      )}
      <div className="flex flex-wrap gap-2">
        <Button busy={busy} onClick={() => run(async () => {
          const r = await api.post(`/inventory/products/${product.id}/discontinue`, { ...(reason.trim() ? { reason: reason.trim() } : {}), stopSelling: !!(sold && stopSelling) });
          const parts = ['Discontinued.'];
          if (r.removedFromDrafts) parts.push(`Taken off ${r.removedFromDrafts} draft order${r.removedFromDrafts === 1 ? '' : 's'}.`);
          if (r.onOrder?.length) parts.push(`Still on ${r.onOrder.map((o) => `${o.number} (${o.supplier?.name || 'supplier'})`).join(', ')}: tell the supplier if you don't want it.`);
          if (r.stoppedSelling) parts.push('Hidden from billing.');
          else if (Number(r.left) > 0 && sold?.active) parts.push(`${qty(r.left)} left can still be sold.`);
          setOpen(false);
          onDone(parts.join(' '));
        })}>Discontinue</Button>
        <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </div>
  );
}

/** One line of an item's settings: what it is now, and Edit to change it (the fields only show while editing). */
function SettingRow({ label, summary, badge, editLabel = 'Edit', canEdit, editing, onEdit, onDone, children }) {
  return (
    <div className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-xs text-white/50">{label}</div>
          <div className="text-sm text-white mt-0.5 flex flex-wrap items-center gap-2">{summary}{badge}</div>
        </div>
        {canEdit && (editing
          ? <button type="button" onClick={onDone} className="text-sm text-white/60 hover:text-white shrink-0">Done</button>
          : <button type="button" onClick={onEdit} className="text-sm font-medium text-white/80 hover:text-white underline underline-offset-4 shrink-0">{editLabel}</button>)}
      </div>
      {editing && <div className="mt-3">{children}</div>}
    </div>
  );
}

/** How a stock item is sold to clients: price, GST and HSN, on sale or hidden; the owner can change it or put it on sale. */
function ForSale({ product, isOwner, onSaved, onError }) {
  const sale = product.soldAs;
  const [editing, setEditing] = useState(false);
  const [price, setPrice] = useState(sale ? Number(sale.price) : '');
  const [setup, setSetup] = useState({ price: '', taxRateId: '', hsn: product.category === 'jewelry' ? '7117' : '' });
  const [rates, setRates] = useState([]);
  useEffect(() => { if (editing && !sale) api.get('/settings/tax-rates').then((r) => setRates(r.filter((x) => x.active))).catch(() => {}); }, [editing, sale]);
  const category = product.category === 'jewelry' ? 'jewelry' : product.category === 'aftercare' ? 'aftercare' : 'other';
  const run = async (fn, msg) => { try { await fn(); setEditing(false); onSaved(msg); } catch (e) { onError(e); } };
  const gst = sale?.taxRates?.[0]?.taxRate?.name;
  return (
    <SettingRow label="Selling to clients" canEdit={isOwner && (product.active || !!sale)} editing={editing} onEdit={() => setEditing(true)} onDone={() => setEditing(false)}
      editLabel={sale ? 'Edit' : 'Sell it'}
      summary={sale ? <span>{rupees(sale.price)}<span className="text-white/50">{gst ? ` · ${gst}` : ''} · HSN {sale.sacHsn}</span></span> : <span className="text-white/60">Not sold to clients</span>}
      badge={sale ? (sale.active ? <Badge tone="ok">On sale</Badge> : <Badge>Hidden from billing</Badge>) : null}>
      {sale ? (
        <div className="flex flex-wrap items-end gap-2">
          <Label label="Client price ₹"><Input type="number" min="0" step="1" className="!w-28" value={price} onChange={(e) => setPrice(e.target.value)} /></Label>
          <Button size="sm" disabled={Number(price) === Number(sale.price) || !(Number(price) > 0)} onClick={() => run(() => api.patch(`/catalog/${sale.id}`, { price: Number(price) }), `Client price now ${rupees(price)}.`)}>Save price</Button>
          <Button size="sm" variant="secondary" className="ml-auto" onClick={() => run(() => api.patch(`/catalog/${sale.id}`, { active: !sale.active }), sale.active ? 'Hidden from billing.' : 'Back on sale.')}>{sale.active ? 'Hide from billing' : 'Put back on sale'}</Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <Label label="Client price ₹"><Input type="number" min="1" className="!w-28" value={setup.price} onChange={(e) => setSetup({ ...setup, price: e.target.value })} /></Label>
          <Label label="GST"><Select className="!w-36" value={setup.taxRateId} onChange={(e) => setSetup({ ...setup, taxRateId: e.target.value })}><option value="">Choose…</option>{rates.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></Label>
          <Label label="HSN"><Input className="!w-24" value={setup.hsn} onChange={(e) => setSetup({ ...setup, hsn: e.target.value.replace(/\D/g, '').slice(0, 8) })} /></Label>
          <Button size="sm" disabled={!(Number(setup.price) > 0) || !setup.taxRateId || !/^\d{4,8}$/.test(setup.hsn)}
            onClick={() => run(() => api.post('/catalog', { kind: 'product', category, name: product.name, sacHsn: setup.hsn, price: Number(setup.price), taxRateId: Number(setup.taxRateId), productId: product.id }), 'Now on sale in Billing.')}>Put on sale</Button>
        </div>
      )}
    </SettingRow>
  );
}

/** When to reorder an item and how many: drives the automatic draft orders (the owner still approves them). */
function ReorderSettings({ product, onSaved, onError, canEdit = true }) {
  const [editing, setEditing] = useState(false);
  const [level, setLevel] = useState(Number(product.reorderPoint) || '');
  const [amount, setAmount] = useState(Number(product.reorderQty) || '');
  const [busy, setBusy] = useState(false);
  const unit = product.unit || 'pcs';
  const changed = Number(level || 0) !== Number(product.reorderPoint) || Number(amount || 0) !== Number(product.reorderQty);
  const lvl = Number(level || 0);
  const qtyN = Number(amount || 0);
  const nowLvl = Number(product.reorderPoint), nowQty = Number(product.reorderQty);
  const summary = !nowLvl
    ? <span className="text-white/60">Uses the studio's low stock level</span>
    : <span>At {nowLvl} or fewer{nowQty ? <span className="text-white/50"> · order {nowQty} {unit}{product.supplier ? ` from ${product.supplier.name}` : ''}</span> : <span className="text-white/50"> · flagged low, no order quantity</span>}</span>;
  const explain = !lvl
    ? 'No reorder level: it uses the studio\'s low stock level, and the morning stock review still suggests reorders from how fast it sells.'
    : !product.supplier
      ? `Shows as low at ${lvl} or fewer. It has no supplier, so it can't be put on an order automatically.`
      : !qtyN
        ? `Shows as low at ${lvl} or fewer. Add a reorder quantity to have it put on a draft order automatically.`
        : `When it drops to ${lvl} or fewer, ${qtyN} ${unit} go on a draft order for ${product.supplier.name}. You approve it before it's sent.`;
  const save = async () => {
    setBusy(true);
    try {
      await api.patch(`/inventory/products/${product.id}`, { reorderPoint: lvl, reorderQty: qtyN });
      setEditing(false);
      onSaved(lvl && qtyN && product.supplier && Number(product.available) <= lvl ? `Saved. It's already at ${qty(product.available)}, so it's been put on a draft order.` : 'Reorder settings saved.');
    } catch (e) { onError(e); } finally { setBusy(false); }
  };
  return (
    <SettingRow label="Reordering" summary={summary} canEdit={canEdit} editing={editing} onEdit={() => setEditing(true)} onDone={() => setEditing(false)}>
      <div className="space-y-2">
        <div className="flex flex-wrap items-end gap-2">
          <Label label="Reorder at (or fewer)"><Input type="number" min="0" className="!w-28" value={level} placeholder="–" onChange={(e) => setLevel(e.target.value)} aria-label="Reorder level" /></Label>
          <Label label={`Order (${unit})`}><Input type="number" min="0" className="!w-28" value={amount} placeholder="–" onChange={(e) => setAmount(e.target.value)} aria-label="Reorder quantity" /></Label>
          <Button size="sm" busy={busy} disabled={!changed || busy} onClick={save}>Save</Button>
        </div>
        <p className="text-xs text-white/55">{explain}</p>
      </div>
    </SettingRow>
  );
}

function ProductDetail({ id, canManage, isOwner, onClose, onChanged, inline, drawer }) {
  const [product, setProduct] = useState(null);
  const [movements, setMovements] = useState([]);
  const [count, setCount] = useState({ countedQty: '', lotId: '' });
  const [adjust, setAdjust] = useState({ quantity: '', reason: 'wastage', note: '', lotId: '' });
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [mode, setMode] = useState(null); // 'count' | 'adjust': which small form is open
  const [confirmOff, setConfirmOff] = useState(false); // discontinuing (from More)
  const history = usePaged(movements, 5);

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
      setMode(null);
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
      setMode(null);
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
  const status = Number(product.onHand) < 0 ? <Badge tone="danger">Recount</Badge> : Number(product.available) <= 0 ? <Badge tone="danger">Out</Badge> : product.low ? <Badge tone="warn">Low</Badge> : null;
  const stockCell = (label, value) => (
    <div className="flex-1 px-4 py-3 first:pl-4">
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
      <div className="text-xs text-white/50">{label}</div>
    </div>
  );
  const content = (
      <div className="space-y-6">
        <ErrorBox error={error} />
        {notice && <Notice>{notice}</Notice>}
        {canManage && (!product.active || confirmOff) && (
          <Discontinue product={product} open={product.active ? true : undefined} onCancel={() => setConfirmOff(false)}
            onDone={(msg) => { setConfirmOff(false); setNotice(msg); load(); onChanged(); }} onError={setError} />
        )}

        {/* Who it is */}
        <div className="flex items-center gap-4">
          <PhotoPicker
            imageUrl={product.imageUrl} alt={product.name} size="w-16 h-16" disabled={!canManage}
            uploadPath={`/inventory/products/${product.id}/photo`}
            onUploaded={(url) => { setProduct({ ...product, imageUrl: url }); onChanged(); }}
          />
          <div className="min-w-0 flex-1">
            <div className="text-sm text-white/60 font-mono truncate">{product.sku}</div>
            <div className="text-sm text-white/60 truncate">{[CATEGORY[product.category], product.supplier?.name].filter(Boolean).join(' · ')}</div>
            {status && <div className="mt-1">{status}</div>}
          </div>
          {canManage && product.active && <MoreMenu label="More" items={[{ label: 'Discontinue item', danger: true, onClick: () => setConfirmOff(true) }]} />}
        </div>

        {/* Stock now */}
        <div className="ia-tile flex divide-x divide-white/10 !p-0">
          {stockCell('On hand', qty(product.onHand))}
          {stockCell('Held for clients', qty(product.reserved))}
          {stockCell('Available', qty(product.available))}
        </div>

        {/* Settings */}
        <div className="ia-tile !p-4 divide-y divide-white/10">
          {product.active && <ReorderSettings product={product} canEdit={canManage} onSaved={(msg) => { setNotice(msg); load(); onChanged(); }} onError={setError} />}
          {(product.active || product.soldAs) && <ForSale product={product} isOwner={isOwner} onSaved={(msg) => { setNotice(msg); load(); onChanged(); }} onError={setError} />}
        </div>

        {/* Count or correct */}
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button variant={mode === 'count' ? 'primary' : 'secondary'} onClick={() => setMode(mode === 'count' ? null : 'count')}>Count shelf</Button>
            {canManage && <Button variant={mode === 'adjust' ? 'primary' : 'secondary'} onClick={() => setMode(mode === 'adjust' ? null : 'adjust')}>Adjust stock</Button>}
          </div>
          {mode === 'count' && (
            <form onSubmit={submitCount} className="ia-tile !p-4 space-y-3">
              {lotSelect(count.lotId, (v) => setCount({ ...count, lotId: v }))}
              <div className="flex flex-wrap items-end gap-2">
                <Label label="Counted on the shelf"><Input type="number" min="0" step="1" className="!w-36" value={count.countedQty} onChange={(e) => setCount({ ...count, countedQty: e.target.value })} required autoFocus /></Label>
                <Button type="submit">Save count</Button>
              </div>
              <p className="text-xs text-white/50">Records the difference against {qty(product.onHand)} on hand.</p>
            </form>
          )}
          {mode === 'adjust' && canManage && (
            <form onSubmit={submitAdjust} className="ia-tile !p-4 space-y-3">
              {lotSelect(adjust.lotId, (v) => setAdjust({ ...adjust, lotId: v }))}
              <div className="flex flex-wrap items-end gap-2">
                <Label label="Change"><Input type="number" step="1" className="!w-28" value={adjust.quantity} onChange={(e) => setAdjust({ ...adjust, quantity: e.target.value })} required placeholder="e.g. −1" autoFocus /></Label>
                <Label label="Reason">
                  <Select className="!w-36" value={adjust.reason} onChange={(e) => setAdjust({ ...adjust, reason: e.target.value })}>
                    <option value="wastage">Wastage</option><option value="adjustment">Adjustment</option><option value="return">Return</option>
                  </Select>
                </Label>
              </div>
              <Label label="What happened?"><Input value={adjust.note} onChange={(e) => setAdjust({ ...adjust, note: e.target.value })} required minLength={3} placeholder="e.g. Dropped one, bottle cracked" /></Label>
              <Button type="submit">Record adjustment</Button>
            </form>
          )}
        </div>

        {product.trackLots && product.lots.length > 0 && (
          <div>
            <h3 className="font-semibold mb-2">Lots</h3>
            <ul className="ia-tile !p-0 divide-y divide-white/10 text-sm">
              {product.lots.map((l) => (
                <li key={l.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="font-mono">{l.lotNo}</span>
                  <span className="text-white/50">{l.expiry ? `expires ${day(l.expiry)}` : 'no expiry'}</span>
                  <span className="ml-auto tabular-nums">{qty(l.balance)} left</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <h3 className="font-semibold mb-2">History</h3>
          {movements.length === 0 ? <p className="text-sm text-white/50">Nothing recorded yet.</p> : (
            <ul className="divide-y divide-white/10 text-sm">
              {history.shown.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div>{REASON[r.reason] || r.reason}{r.lot?.lotNo ? <span className="text-white/50"> · lot {r.lot.lotNo}</span> : ''}</div>
                    <div className="text-xs text-white/50 truncate">
                      {new Date(r.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}
                      {(r.note || r.refType === 'invoice') ? ` · ${r.note || `Invoice #${r.refId}`}` : ''}
                    </div>
                  </div>
                  <span className={`tabular-nums font-semibold ${Number(r.quantity) < 0 ? 'text-rose-200' : 'text-emerald-200'}`}>{Number(r.quantity) > 0 ? '+' : ''}{qty(r.quantity)}</span>
                </li>
              ))}
            </ul>
          )}
          {history.pager}
        </div>
      </div>
  );
  // In a side drawer (from the list), under its row (inline), or as its own panel.
  if (drawer) return content;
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
              <Label className="col-span-6 md:col-span-2" label="Expiry"><DatePicker value={l.expiry} onChange={(v) => set({ expiry: v })} disabled={p && !p.trackLots} clearable /></Label>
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
/** Opens the order's PDF (approved orders only) to save or send to the supplier. */
const openPoPdf = async (id, onError) => {
  try {
    const { url } = await api.get(`/inventory/purchase-orders/${id}/pdf-link`);
    window.open(url, '_blank', 'noopener');
  } catch (e) { onError(e); }
};
const when = (d) => (d ? new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : '');

/** One purchase order in full: supplier, who raised and approved it, each item with stock now; drafts can be edited. */
function PurchaseOrderDetail({ id, onClose, onChanged, products, drawer }) {
  const [po, setPo] = useState(null);
  const [edit, setEdit] = useState(null); // draft lines being changed
  const [pickKey, setPickKey] = useState(0);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api.get(`/inventory/purchase-orders/${id}`).then((p) => { setPo(p); setEdit(null); }).catch(setError), [id]);
  useEffect(() => { load(); }, [load]);
  if (!po) return <div className="p-3 text-sm text-white/60">{error ? <ErrorBox error={error} /> : 'Loading…'}</div>;
  const draft = po.status === 'draft';
  const rows = edit ?? po.lines.map((l) => ({ productId: l.productId, quantity: Number(l.quantity), unitCost: l.unitCost != null ? Number(l.unitCost) : '' }));
  const setRow = (i, patch) => setEdit(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  // Adding an item already on the order adds to its quantity (an order lists each item once).
  const addItem = (productId) => {
    const p = products.find((x) => String(x.id) === String(productId));
    if (!p) return;
    const at = rows.findIndex((r) => r.productId === p.id);
    if (at >= 0) setEdit(rows.map((r, j) => (j === at ? { ...r, quantity: Number(r.quantity || 0) + 1 } : r)));
    else setEdit([...rows, { productId: p.id, quantity: Math.max(1, Number(p.reorderQty) || 1), unitCost: p.unitCost != null ? Number(p.unitCost) : '' }]);
    setPickKey((k) => k + 1);
  };
  const lineOf = (productId) => po.lines.find((l) => l.productId === productId);
  const infoOf = (productId) => {
    const l = lineOf(productId);
    if (l) return { ...l.product, available: l.available };
    const p = products.find((x) => x.id === productId) || {};
    return { name: p.name, sku: p.sku, imageUrl: p.imageUrl, unit: p.unit, reorderPoint: p.reorderPoint, available: p.available };
  };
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
    <div className={drawer ? 'space-y-4' : 'rounded-xl border border-white/15 bg-black/30 p-4 space-y-4 cursor-default'} onClick={(e) => e.stopPropagation()}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="text-sm space-y-1">
          <div><Badge tone={PO_TONE[po.status]}>{PO_STATUS[po.status] || po.status}</Badge></div>
          <div className="text-white/70">Raised {when(po.createdAt)} by {po.createdByName || 'staff'}{po.approvedAt ? ` · approved ${when(po.approvedAt)}${po.approvedByName ? ` by ${po.approvedByName}` : ''}` : ''}{po.sentAt ? ` · sent ${when(po.sentAt)}` : ''}</div>
          <div className="text-white/70">Supplier: <strong className="text-white">{s.name}</strong>{[s.phone, s.email, s.gstin && `GSTIN ${s.gstin}`].filter(Boolean).map((x) => ` · ${x}`).join('')}{s.leadTimeDays ? ` · usually ${s.leadTimeDays} days to arrive` : ''}</div>
          {po.notes && <div className="text-white/70">Why: {po.notes}</div>}
        </div>
        {!drawer && <Button variant="secondary" onClick={onClose}>Close</Button>}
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
            {rows.map((r, i) => {
              const info = infoOf(r.productId);
              const l = lineOf(r.productId);
              return (
                <tr key={r.productId} className={`border-t border-white/10 ${Number(r.quantity) === 0 && draft ? 'opacity-50' : ''}`}>
                  <td className="p-2 w-12">{info.imageUrl ? <img src={info.imageUrl} alt="" className="w-10 h-10 object-contain rounded bg-white" /> : <div className="w-10 h-10 rounded bg-white/5" />}</td>
                  <td className="p-2"><div>{info.name}{!l && <span className="ml-2"><Badge tone="info">Added</Badge></span>}</div><div className="text-xs text-white/50 font-mono">{info.sku}</div></td>
                  <td className="p-2 text-right tabular-nums">{qty(info.available ?? 0)}{Number(info.reorderPoint) > 0 && <div className="text-xs text-white/50">low at {qty(info.reorderPoint)}</div>}</td>
                  <td className="p-2 text-right tabular-nums">
                    {draft ? <Input type="number" min="0" step="1" className="!w-20 text-right" aria-label="Quantity to order" value={r.quantity} onChange={(e) => setRow(i, { quantity: e.target.value })} /> : `${qty(r.quantity)} ${info.unit || ''}`}
                  </td>
                  <td className="p-2 text-right tabular-nums">{qty(l?.receivedQty ?? 0)}</td>
                  <td className="p-2 text-right tabular-nums">
                    {draft ? <Input type="number" min="0" step="0.01" className="!w-24 text-right" aria-label="Cost each" value={r.unitCost} placeholder="–" onChange={(e) => setRow(i, { unitCost: e.target.value })} /> : r.unitCost !== '' ? rupees(r.unitCost) : '–'}
                  </td>
                  <td className="p-2 text-right tabular-nums">{r.unitCost !== '' ? rupees(Number(r.quantity || 0) * Number(r.unitCost || 0)) : '–'}</td>
                </tr>
              );
            })}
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
        <div className="max-w-md">
          <Label label="+ Add an item to this order">
            <ItemSearch key={pickKey} items={products} value="" onChange={(pid) => pid && addItem(pid)} placeholder="Search name or code" />
          </Label>
        </div>
      )}
      {draft && (
        <div className="flex flex-wrap items-center gap-2">
          <Button busy={busy} disabled={!edit} onClick={save}>Save changes</Button>
          {edit && <Button variant="secondary" onClick={() => setEdit(null)}>Undo</Button>}
          <span className="text-xs text-white/60">Set a quantity to 0 to take an item off the order.</span>
        </div>
      )}
      {['approved', 'sent', 'partially_received', 'received'].includes(po.status) && (
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => openPoPdf(po.id, setError)}>Download PDF</Button>
          <span className="text-xs text-white/60">{po.status === 'approved' ? 'Send it to the supplier, then press Mark sent.' : 'The order as sent to the supplier.'}</span>
        </div>
      )}
      {draft && <p className="text-xs text-white/60">The PDF to send the supplier is available once the order is approved.</p>}
      {['approved', 'sent', 'partially_received'].includes(po.status) && (
        <p className="text-sm text-white/60">When it arrives, record it under <strong>Record a delivery</strong> and choose this order: the received amounts fill in here.</p>
      )}
    </div>
  );
}

/** A new purchase order: supplier, items (search; cost from the item's last cost), note. Saved as a draft. */
function NewPurchaseOrder({ products, onCreated, onCancel }) {
  const [suppliers, setSuppliers] = useState([]);
  const [supplierId, setSupplierId] = useState('');
  const [newSupplier, setNewSupplier] = useState({ name: '', phone: '' });
  const [rows, setRows] = useState([]);
  const [notes, setNotes] = useState('');
  const [pickKey, setPickKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { api.get('/inventory/suppliers').then((s) => setSuppliers(s.filter((x) => x.active !== false))).catch(setError); }, []);
  const add = (p, quantity) => setRows((rs) => {
    const at = rs.findIndex((r) => r.productId === p.id);
    if (at >= 0) return rs.map((r, j) => (j === at ? { ...r, quantity: Number(r.quantity || 0) + (quantity || 1) } : r));
    return [...rs, { productId: p.id, quantity: quantity || Math.max(1, Number(p.reorderQty) || 1), unitCost: p.unitCost != null ? Number(p.unitCost) : '' }];
  });
  const lowFromSupplier = products.filter((p) => p.low && supplierId && supplierId !== 'new' && String(p.supplierId) === String(supplierId) && !rows.some((r) => r.productId === p.id));
  const set = (i, patch) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const total = rows.reduce((s, r) => s + Number(r.quantity || 0) * Number(r.unitCost || 0), 0);
  const save = async () => {
    setBusy(true); setError(null);
    try {
      let sid = Number(supplierId);
      if (supplierId === 'new') sid = (await api.post('/inventory/suppliers', { name: newSupplier.name.trim(), ...(newSupplier.phone.trim() ? { phone: newSupplier.phone.trim() } : {}) })).id;
      await api.post('/inventory/purchase-orders', {
        supplierId: sid, notes: notes.trim() || undefined,
        lines: rows.filter((r) => Number(r.quantity) > 0).map((r) => ({ productId: r.productId, quantity: Number(r.quantity), ...(r.unitCost !== '' ? { unitCost: Number(r.unitCost) } : {}) })),
      });
      onCreated();
    } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const problems = [];
  if (!supplierId) problems.push('Choose the supplier.');
  if (supplierId === 'new' && newSupplier.name.trim().length < 2) problems.push('Enter the new supplier\'s name.');
  if (!rows.some((r) => Number(r.quantity) > 0)) problems.push('Add at least one item.');
  return (
    <div className="rounded-xl border border-white/15 bg-black/30 p-4 space-y-4 mb-4">
      <h3 className="font-semibold">New purchase order</h3>
      <ErrorBox error={error} />
      <div className="flex flex-wrap gap-3 items-end">
        <Label label="Supplier">
          <Select className="!w-64" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">Choose…</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            <option value="new">+ New supplier…</option>
          </Select>
        </Label>
        {supplierId === 'new' && (
          <>
            <Label label="Supplier name"><Input value={newSupplier.name} onChange={(e) => setNewSupplier({ ...newSupplier, name: e.target.value })} /></Label>
            <Label label="Phone (optional)"><Input value={newSupplier.phone} onChange={(e) => setNewSupplier({ ...newSupplier, phone: e.target.value })} /></Label>
          </>
        )}
      </div>
      {lowFromSupplier.length > 0 && (
        <div className="text-sm flex flex-wrap items-center gap-2">
          <span className="text-white/70">{lowFromSupplier.length} low-stock item{lowFromSupplier.length > 1 ? 's' : ''} from this supplier.</span>
          <Button size="sm" variant="secondary" onClick={() => lowFromSupplier.forEach((p) => add(p))}>Add them</Button>
        </div>
      )}
      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-white/60 text-left">
              <tr><th className="p-2" colSpan={2}>Item</th><th className="p-2 text-right">In stock now</th><th className="p-2 text-right">Quantity</th><th className="p-2 text-right">Cost each</th><th className="p-2 text-right">Amount</th><th className="p-2" /></tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const p = products.find((x) => x.id === r.productId) || {};
                return (
                  <tr key={r.productId} className="border-t border-white/10">
                    <td className="p-2 w-12">{p.imageUrl ? <img src={p.imageUrl} alt="" className="w-10 h-10 object-contain rounded bg-white" /> : <div className="w-10 h-10 rounded bg-white/5" />}</td>
                    <td className="p-2"><div>{p.name}</div><div className="text-xs text-white/50 font-mono">{p.sku}</div></td>
                    <td className="p-2 text-right tabular-nums">{qty(p.available ?? 0)}</td>
                    <td className="p-2 text-right"><Input type="number" min="1" step="1" className="!w-20 text-right" aria-label="Quantity" value={r.quantity} onChange={(e) => set(i, { quantity: e.target.value })} /></td>
                    <td className="p-2 text-right"><Input type="number" min="0" step="0.01" className="!w-24 text-right" aria-label="Cost each" placeholder="–" value={r.unitCost} onChange={(e) => set(i, { unitCost: e.target.value })} /></td>
                    <td className="p-2 text-right tabular-nums">{r.unitCost !== '' ? rupees(Number(r.quantity || 0) * Number(r.unitCost || 0)) : '–'}</td>
                    <td className="p-2 text-right"><button type="button" className="text-xs underline text-white/60 hover:text-white" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</button></td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot><tr className="border-t border-white/15"><td className="p-2 text-white/60" colSpan={5}>Total</td><td className="p-2 text-right font-semibold tabular-nums">{rupees(total)}</td><td /></tr></tfoot>
          </table>
        </div>
      )}
      <div className="max-w-md">
        <Label label={rows.length ? '+ Add another item' : 'Add an item'}>
          <ItemSearch key={pickKey} items={products} value="" onChange={(pid) => { const p = products.find((x) => String(x.id) === String(pid)); if (p) { add(p); setPickKey((k) => k + 1); } }} />
        </Label>
      </div>
      <Label label="Note for this order (optional)"><Input value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Need before the Diwali rush" /></Label>
      {problems.length > 0 && rows.length > 0 && <ul className="text-sm text-amber-200 list-disc pl-5">{problems.map((x) => <li key={x}>{x}</li>)}</ul>}
      <div className="flex flex-wrap items-center gap-2">
        <Button busy={busy} disabled={busy || problems.length > 0} onClick={save}>Save as draft</Button>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
        <span className="text-xs text-white/60">Drafts wait for the owner's approval before they're sent.</span>
      </div>
    </div>
  );
}

function PurchaseOrders({ orders, products, isOwner, onChanged }) {
  const [error, setError] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);
  const act = (id, action) => api.post(`/inventory/purchase-orders/${id}/${action}`).then(onChanged).catch(setError);
  return (
    <Panel title="Purchase orders" actions={!creating && <Button onClick={() => setCreating(true)}>New purchase order</Button>}>
      <ErrorBox error={error} />
      {creating && <NewPurchaseOrder products={products} onCancel={() => setCreating(false)} onCreated={() => { setCreating(false); onChanged(); }} />}
      <DataTable
        rows={orders}
        onRowClick={(r) => setOpenId(r.id)}
        empty="No purchase orders. Low stock creates a draft here automatically."
        columns={[
          { key: 'number', label: 'Order', render: (r) => <span className="font-mono whitespace-nowrap">{r.number}</span> },
          { key: 'supplier', label: 'Supplier', render: (r) => <div className="min-w-[8.5rem]">{r.supplier.name}</div> },
          {
            key: 'lines', label: 'Items', render: (r) => (
              <ul className="max-w-[14rem] space-y-0.5">
                {r.lines.slice(0, 3).map((l) => (
                  <li key={l.id} className="flex gap-2"><span className="truncate" title={l.product.name}>{l.product.name}</span><span className="text-white/60 whitespace-nowrap">× {qty(l.quantity)}</span></li>
                ))}
                {r.lines.length > 3 && <li className="text-xs text-white/50">+{r.lines.length - 3} more</li>}
              </ul>
            ),
          },
          { key: 'by', label: 'Created by', render: (r) => (r.createdByType === 'user' ? 'Staff' : 'Automatic') },
          { key: 'total', label: 'Total', right: true, render: (r) => { const t = r.lines.reduce((s, l) => s + Number(l.quantity) * Number(l.unitCost ?? 0), 0); return t ? rupees(t) : '–'; } },
          { key: 'status', label: 'Status', render: (r) => <Badge tone={PO_TONE[r.status]}>{r.status.replace('_', ' ')}</Badge> },
          {
            key: 'actions', label: '', render: (r) => (
              <div className="flex flex-nowrap gap-2 justify-end whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                {isOwner && r.status === 'draft' && <Button size="sm" variant="success" onClick={() => act(r.id, 'approve')}>Approve</Button>}
                {['approved', 'sent', 'partially_received', 'received'].includes(r.status) && <Button size="sm" variant="secondary" onClick={() => openPoPdf(r.id, setError)}>PDF</Button>}
                {r.status === 'approved' && <Button size="sm" variant="secondary" onClick={() => act(r.id, 'mark-sent')}>Mark sent</Button>}
                {isOwner && ['draft', 'approved', 'sent'].includes(r.status) && <Button size="sm" variant="secondary" onClick={() => act(r.id, 'cancel')}>Cancel</Button>}
              </div>
            ),
          },
        ]}
      />
      {openId && (
        <Drawer title={`Purchase order ${orders.find((o) => o.id === openId)?.number || ''}`} onClose={() => setOpenId(null)}>
          <PurchaseOrderDetail key={openId} id={openId} drawer products={products} onClose={() => setOpenId(null)} onChanged={onChanged} />
        </Drawer>
      )}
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
