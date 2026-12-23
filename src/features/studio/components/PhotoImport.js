import React, { useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '../../../shared/api/endpoints';
import { getAuthToken } from '../../../shared/utils/auth';
import { api } from '../api';
import { Badge, Button, ErrorBox, Input, Notice, Select } from './ui';
import ItemSearch from './ItemSearch';

const CATEGORY = { jewelry: 'Jewelry', needle: 'Needles', ink: 'Ink', pmu_pigment: 'PMU pigment', consumable: 'Consumables', aftercare: 'Aftercare' };
const BATCH = 6; // photos read per request
const SAVED = 'ia.stock.photoImport'; // rows being checked, so closing the drawer doesn't lose them
const qty = (v) => Number(v).toLocaleString('en-IN', { maximumFractionDigits: 3 });

/** Phone photos are large: send a 1568px JPEG (what Claude reads anyway), which also uploads fast. */
async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1568 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
  return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
}

const load = () => { try { return JSON.parse(localStorage.getItem(SAVED) || 'null'); } catch { return null; } };
const save = (rows) => { try { rows.length ? localStorage.setItem(SAVED, JSON.stringify(rows)) : localStorage.removeItem(SAVED); } catch { /* private mode */ } };

/**
 * Add stock from product photos: drop all the photos, each becomes a row with a suggested name and type
 * (and the stock item it already is, if any); type the counts, fix names, then add them all at once.
 */
export default function PhotoImport({ isOwner, onDone }) {
  const [rows, setRows] = useState(() => load() ?? []);
  const [products, setProducts] = useState([]);
  const [reading, setReading] = useState(null); // { done, total }
  const [failed, setFailed] = useState([]);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [restored] = useState(() => (load() ?? []).length);
  const input = useRef(null);

  useEffect(() => { api.get('/inventory/products').then(setProducts).catch(() => setProducts([])); }, []);
  useEffect(() => { save(rows); }, [rows]);

  const set = (i, patch) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const remove = (i) => setRows((rs) => rs.filter((_, k) => k !== i));

  const read = async (files) => {
    const photos = [...files].filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
    if (!photos.length) return;
    setError(null); setNotice(null); setFailed([]);
    setReading({ done: 0, total: photos.length });
    const bad = [];
    for (let i = 0; i < photos.length; i += BATCH) {
      const batch = photos.slice(i, i + BATCH);
      const form = new FormData();
      for (const f of batch) {
        try { form.append('photo', await shrink(f)); } catch { bad.push(`${f.name} (this photo type can't be opened here; save it as JPG)`); }
      }
      if (form.getAll('photo').length) {
        try {
          const res = await fetch(`${API_BASE_URL}/inventory/photo-import/read`, { method: 'POST', headers: { Authorization: `Bearer ${getAuthToken()}` }, body: form });
          const body = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error([].concat(body.message || `Couldn't read the photos (${res.status})`).join(' '));
          setRows((rs) => [...rs, ...body.rows.map((r) => ({
            photoKey: r.photoKey, photoUrl: r.photoUrl, fileName: r.fileName, name: r.name, category: r.category, unit: r.unit,
            unclear: r.unclear, details: r.details, match: r.match, productId: r.match && !r.match.trackLots ? r.match.id : null,
            quantity: '', unitCost: '', clientPrice: '',
          }))]);
        } catch (e) {
          bad.push(...batch.map((f) => f.name));
          setError(e);
        }
      }
      setReading({ done: Math.min(i + BATCH, photos.length), total: photos.length });
    }
    setFailed(bad);
    setReading(null);
  };

  const missing = rows.filter((r) => r.quantity === '' || !(Number(r.quantity) >= 0) || (!r.productId && r.name.trim().length < 2)).length;
  const addAll = async () => {
    setError(null); setNotice(null); setBusy(true);
    try {
      const res = await api.post('/inventory/photo-import/add', {
        rows: rows.map((r) => ({
          photoKey: r.photoKey, name: r.name.trim(), category: r.category, unit: r.unit || 'pcs', quantity: Number(r.quantity),
          ...(r.productId ? { productId: r.productId } : {}),
          ...(r.unitCost !== '' ? { unitCost: Number(r.unitCost) } : {}),
          ...(isOwner && !r.productId && r.clientPrice !== '' ? { clientPrice: Number(r.clientPrice) } : {}),
        })),
      });
      setRows([]);
      setNotice(`Added ${res.created} new item${res.created === 1 ? '' : 's'}${res.counted ? ` and updated the count of ${res.counted} existing item${res.counted === 1 ? '' : 's'}` : ''}.`);
      onDone?.();
    } catch (e) { setError(e); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-4 text-white">
      <ErrorBox error={error} />
      {notice && <Notice>{notice}</Notice>}
      {restored > 0 && rows.length > 0 && !reading && <p className="text-sm text-white/60">Continuing where you left off: {rows.length} photo{rows.length === 1 ? '' : 's'} still to add.</p>}

      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!reading) read(e.dataTransfer.files); }}
        className={`rounded-2xl border border-dashed p-6 text-center transition ${over ? 'border-white/60 bg-white/10' : 'border-white/20 bg-white/[0.03]'}`}
      >
        {reading ? (
          <div className="space-y-2">
            <div className="text-sm">Reading photos… {reading.done} of {reading.total}</div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden max-w-sm mx-auto"><div className="h-full bg-white/70 transition-all" style={{ width: `${(reading.done / reading.total) * 100}%` }} /></div>
          </div>
        ) : (
          <>
            <div className="text-sm">Drop all your product photos here, one item per photo</div>
            <div className="text-xs text-white/50 mt-1">Each photo becomes a row with a suggested name and type. Items already in stock are recognised.</div>
            <Button variant="secondary" className="mt-3" onClick={() => input.current?.click()}>Choose photos</Button>
            <input ref={input} type="file" multiple accept="image/*" className="hidden" aria-label="Product photos" onChange={(e) => { read(e.target.files); e.target.value = ''; }} />
          </>
        )}
      </div>
      {failed.length > 0 && <p className="text-sm text-amber-300">Not read: {failed.join(', ')}. Drop {failed.length === 1 ? 'it' : 'them'} again.</p>}

      {rows.length > 0 && (
        <>
          <div className="space-y-2">
            {rows.map((r, i) => {
              const existing = r.productId ? products.find((p) => p.id === r.productId) ?? r.match : null;
              return (
                <div key={r.photoKey} className="ia-tile rounded-xl p-3 flex gap-3 items-start">
                  <a href={r.photoUrl} target="_blank" rel="noreferrer" className="shrink-0" title="Open the photo">
                    <img src={r.photoUrl} alt="" loading="lazy" className="w-20 h-20 object-contain rounded-lg bg-white" />
                  </a>
                  <div className="flex-1 min-w-0 space-y-2">
                    {existing ? (
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <Badge tone="ok">Already in stock</Badge>
                        <span className="truncate">{existing.name}</span>
                        <span className="text-white/50">has {qty(existing.onHand ?? 0)}</span>
                        <button type="button" className="text-xs underline text-white/60" onClick={() => set(i, { productId: null })}>It's a new item</button>
                      </div>
                    ) : (
                      <div className="grid sm:grid-cols-[1fr_9rem_5rem] gap-2">
                        <Input value={r.name} onChange={(e) => set(i, { name: e.target.value })} placeholder="Name" aria-label="Name" />
                        <Select value={r.category} onChange={(e) => set(i, { category: e.target.value })} aria-label="Type">
                          {Object.entries(CATEGORY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </Select>
                        <Input value={r.unit} onChange={(e) => set(i, { unit: e.target.value })} placeholder="pcs" aria-label="Counted in" />
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-1.5 text-sm">
                        <span className="text-white/60">{existing ? 'Count now' : 'How many'}</span>
                        <Input type="number" min="0" className={`!w-20 ${r.quantity === '' ? 'ring-1 ring-amber-400/60' : ''}`} value={r.quantity} onChange={(e) => set(i, { quantity: e.target.value })} aria-label="How many" />
                      </label>
                      <label className="flex items-center gap-1.5 text-sm">
                        <span className="text-white/60">Cost ₹</span>
                        <Input type="number" min="0" className="!w-24" value={r.unitCost} onChange={(e) => set(i, { unitCost: e.target.value })} placeholder="optional" aria-label="Cost per piece" />
                      </label>
                      {isOwner && !existing && (
                        <label className="flex items-center gap-1.5 text-sm" title="Leave empty if clients don't buy it">
                          <span className="text-white/60">Sell at ₹</span>
                          <Input type="number" min="0" className="!w-24" value={r.clientPrice} onChange={(e) => set(i, { clientPrice: e.target.value })} placeholder="not sold" aria-label="Client price" />
                        </label>
                      )}
                      {!existing && (
                        <div className="w-56">
                          <ItemSearch items={products.filter((p) => !p.trackLots)} value="" onChange={(pid) => pid && set(i, { productId: Number(pid) })} placeholder="Or pick an existing item" limit={6} />
                        </div>
                      )}
                    </div>
                    {(r.unclear || r.match?.trackLots) && (
                      <p className="text-xs text-amber-300/90">{r.match?.trackLots ? `Looks like "${r.match.name}", which is counted by lot: count it on its own page instead, or add this as a new item.` : r.unclear}</p>
                    )}
                  </div>
                  <button type="button" onClick={() => remove(i)} className="text-white/40 hover:text-white text-lg leading-none px-1" aria-label={`Remove ${r.name || 'this photo'}`}>×</button>
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-3 sticky bottom-0 py-3 ia-chrome rounded-xl px-3">
            <Button busy={busy} disabled={busy || !!reading || missing > 0} onClick={addAll}>Add all {rows.length}</Button>
            <span className="text-sm text-white/60">{missing ? `${missing} row${missing === 1 ? '' : 's'} still need${missing === 1 ? 's' : ''} a count${rows.some((r) => !r.productId && r.name.trim().length < 2) ? ' or a name' : ''}` : 'New items get their count as opening stock; existing items are set to the count you typed.'}</span>
            <button type="button" className="ml-auto text-sm text-white/50 underline" onClick={() => { if (window.confirm('Clear all the rows? The photos will need to be added again.')) setRows([]); }}>Clear all</button>
          </div>
        </>
      )}
    </div>
  );
}
