import React, { useEffect, useMemo, useRef, useState } from 'react';
import { prepareImageForUpload } from '../../../shared/utils/imageUpload';
import { Button, ErrorBox, Input, Label, Select, Textarea } from '../components/ui';
import PhoneInput, { phoneLooksValid } from '../components/PhoneInput';
import { todayIndia } from '../api';
import SignaturePad from './SignaturePad';

/** Same choices (and stored values) as the old consent forms, so the records stay comparable. */
const HEARD_ABOUT_US = [
  ['social-media', 'Social media (Instagram / Facebook)'],
  ['google-search', 'Google search'],
  ['friend-recommendation', 'Friend or family recommendation'],
  ['walk-in', 'Walk-in'],
  ['online-advertisement', 'Online advertisement'],
  ['other', 'Other'],
];

const visible = (field, answers) => {
  if (!field.showIf) return true;
  const v = answers[field.showIf.field];
  const vals = Array.isArray(v) ? v : [v];
  if (field.showIf.equals !== undefined) return vals.includes(field.showIf.equals);
  if (field.showIf.in) return vals.some((x) => field.showIf.in.includes(x));
  return false;
};

const optionsFor = (f, answers) =>
  f.optionsByField ? f.optionsByField.options[answers[f.optionsByField.field]] || [] : f.options || [];

const ageOn = (dob, on) => {
  if (!dob) return null;
  const [by, bm, bd] = dob.split('-').map(Number);
  const [y, m, d] = on.split('-').map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
};

function YesNo({ value, onChange, name }) {
  return (
    <div className="flex gap-2" role="radiogroup">
      {[true, false].map((v) => (
        <button
          key={String(v)}
          type="button"
          role="radio"
          aria-checked={value === v}
          name={name}
          onClick={() => onChange(v)}
          className={`px-5 py-2 rounded-lg border text-sm font-semibold transition ${
            value === v ? 'bg-white text-black border-white' : 'bg-black/30 text-white border-white/25 hover:bg-white/10'
          }`}
        >
          {v ? 'Yes' : 'No'}
        </button>
      ))}
    </div>
  );
}

/**
 * Renders a consent template and submits it. Used by the studio tablet and by home links.
 * Props: template, client (api from clientApi), initialClient, returning ({ firstName, phoneLast4, needsDateOfBirth, isMinor }
 * for a client already on file: their details aren't asked again), onNotMe, serviceDate, artistName, onDone(result)
 */
export default function ConsentForm({ template, client, initialClient = {}, returning = null, onNotMe, serviceDate, artistName, onDone }) {
  const schema = template.schema;
  const [person, setPerson] = useState({ name: '', phone: '', dateOfBirth: '', email: '', address: '', heardAboutUs: '', referralPhone: '', referralName: '', ...initialClient });
  // Who the friend's number belongs to (first name and initial), so the client can see it's the right person.
  const [friend, setFriend] = useState(null); // null | 'checking' | { found, name } | { error }
  useEffect(() => {
    const p = person.referralPhone;
    if (person.heardAboutUs !== 'friend-recommendation' || !p || !phoneLooksValid(p) || !client.referrer) { setFriend(null); return undefined; }
    setFriend('checking');
    const t = setTimeout(() => client.referrer(p).then(setFriend).catch((e) => setFriend({ error: e.message })), 500);
    return () => clearTimeout(t);
  }, [person.referralPhone, person.heardAboutUs, client]);
  const [answers, setAnswers] = useState({});
  const [acks, setAcks] = useState([]);
  // Ticked by default at the studio's request; the client can untick any of them before signing.
  const [optIns, setOptIns] = useState({ photo: true, social: true, whatsapp: true });
  const [guardian, setGuardian] = useState({ name: '', relationship: '', phone: '' });
  const [products, setProducts] = useState({});
  const [uploading, setUploading] = useState({});
  const [previews, setPreviews] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  // 1 answers → (artist check on the tablet, if anything needs it) → 2 statements and signature.
  const [stage, setStage] = useState('answers'); // answers | check | sign | declined
  const [flags, setFlags] = useState([]);
  const [reviewers, setReviewers] = useState(null);
  const [approval, setApproval] = useState(null); // { approval, artist }
  const [pick, setPick] = useState({ userId: '', pin: '' });
  // Returning clients keep the details on file unless they choose to update them.
  const [editing, setEditing] = useState(!returning);
  const [prefilled, setPrefilled] = useState(false);
  const [checking, setChecking] = useState(false); // asking for date of birth before showing saved details
  const [checkDob, setCheckDob] = useState('');
  const [checkError, setCheckError] = useState(null);

  // Show the saved details to check and change: straight away on a private link, after a date-of-birth
  // check on the shared studio tablet, and empty if we have no date of birth to check against.
  const startUpdate = () => {
    if (returning?.details) { setPerson({ ...person, ...returning.details }); setPrefilled(true); setEditing(true); }
    else if (returning?.needsDateOfBirth || !client.verifyDetails) setEditing(true);
    else setChecking(true);
  };
  const showSaved = async () => {
    setCheckError(null);
    try {
      const d = await client.verifyDetails(person.phone, checkDob);
      setPerson({ ...person, ...d });
      setPrefilled(true); setChecking(false); setEditing(true);
    } catch (err) { setCheckError(err); }
  };
  const signature = useRef(null);
  const guardianSignature = useRef(null);
  const top = useRef(null);

  const age = ageOn(person.dateOfBirth, serviceDate || todayIndia());
  const isMinor = age !== null ? age < 18 : Boolean(returning?.isMinor);

  const productCategories = useMemo(
    () => [...new Set(schema.sections.flatMap((s) => s.fields).flatMap((f) => (f.type === 'group' ? f.fields || [] : [f])).filter((f) => f.type === 'product').map((f) => f.productCategory || 'jewelry'))],
    [schema],
  );
  useEffect(() => {
    productCategories.forEach((cat) =>
      client.products(cat).then((list) => setProducts((p) => ({ ...p, [cat]: list }))).catch(() => setProducts((p) => ({ ...p, [cat]: [] }))),
    );
  }, [client, productCategories]);

  // Repeated groups (several piercings / tattoos) start with one entry to fill in.
  useEffect(() => {
    const groups = schema.sections.flatMap((s) => s.fields).filter((f) => f.type === 'group');
    if (groups.length) setAnswers((a) => ({ ...Object.fromEntries(groups.map((g) => [g.id, [{}]])), ...a }));
  }, [schema]);

  const set = (id, value) =>
    setAnswers((a) => {
      const next = { ...a, [id]: value };
      // Clear answers to questions that just became hidden or whose options changed.
      for (const f of schema.sections.flatMap((s) => s.fields)) {
        if (!visible(f, next)) delete next[f.id];
        if (f.optionsByField && f.optionsByField.field === id && !optionsFor(f, next).includes(next[f.id])) delete next[f.id];
      }
      return next;
    });

  // previewKey identifies the picture on screen (e.g. "tattoos.1.tattooDesign"); save(key) stores the upload.
  const upload = async (previewKey, file, save) => {
    if (!file) return;
    setUploading((u) => ({ ...u, [previewKey]: true }));
    setError(null);
    try {
      const prepared = await prepareImageForUpload(file);
      const { key } = await client.upload(prepared);
      save(key);
      setPreviews((p) => ({ ...p, [previewKey]: URL.createObjectURL(prepared) }));
    } catch (e) {
      setError(e);
    } finally {
      setUploading((u) => ({ ...u, [previewKey]: false }));
    }
  };

  /** One entry of a repeated group: its answers, and a setter that clears answers that no longer apply. */
  const entryScope = (group, index) => {
    const entries = answers[group.id] || [];
    const values = entries[index] || {};
    const setEntry = (id, value) => setAnswers((a) => {
      const list = [...(a[group.id] || [])];
      const next = { ...(list[index] || {}), [id]: value };
      for (const f of group.fields) {
        if (!visible(f, next)) delete next[f.id];
        if (f.optionsByField && f.optionsByField.field === id && !optionsFor(f, next).includes(next[f.id])) delete next[f.id];
        if (next[f.id] === undefined) delete next[f.id];
      }
      list[index] = next;
      return { ...a, [group.id]: list };
    });
    return { values, set: setEntry, prefix: `${group.id}.${index}.` };
  };

  const basePayload = () => ({
    templateId: template.id,
    // On file and not updating: send just the phone (and a date of birth if we didn't have one).
    client: Object.fromEntries(Object.entries(editing ? person : { phone: person.phone, dateOfBirth: person.dateOfBirth }).filter(([, v]) => v !== '')),
    answers,
    ...(serviceDate ? { serviceDate } : {}),
  });

  /** Step 1 done: check the answers, and on the tablet ask the artist to check anything flagged. */
  const continueToSign = async () => {
    setError(null);
    setApproval(null);
    if (!client.check) { setStage('sign'); return; }
    setBusy(true);
    try {
      const r = await client.check(basePayload());
      setFlags(r.flags);
      if (r.flags.length && client.approve) {
        setReviewers(await client.reviewers().catch(() => ({ pinSet: false, artists: [] })));
        setPick({ userId: '', pin: '' });
        setStage('check');
      } else setStage('sign');
      top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) { fail(err); } finally { setBusy(false); }
  };

  const approveCheck = async () => {
    setError(null);
    setBusy(true);
    try {
      setApproval(await client.approve({ ...basePayload(), ...(pick.userId ? { userId: pick.userId } : {}), pin: pick.pin }));
      setStage('sign');
      top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) { setPick((p) => ({ ...p, pin: '' })); fail(err); } finally { setBusy(false); }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (stage === 'answers') { continueToSign(); return; } // Enter in step 1 means Continue
    if (stage !== 'sign') return;
    setError(null);
    if (!signature.current || signature.current.isEmpty()) return fail('Please sign at the bottom of the form.');
    if (isMinor && (!guardianSignature.current || guardianSignature.current.isEmpty())) return fail('A parent or guardian needs to sign.');
    setBusy(true);
    try {
      const payload = {
        templateId: template.id,
        // On file and not updating: send just the phone (and a date of birth if we didn't have one).
        client: Object.fromEntries(Object.entries(editing ? person : { phone: person.phone, dateOfBirth: person.dateOfBirth }).filter(([, v]) => v !== '')),
        answers,
        ...(approval ? { approval: approval.approval } : {}),
        acknowledgements: acks,
        optIns,
        signature: signature.current.toDataURL(),
        ...(serviceDate ? { serviceDate } : {}),
        ...(artistName ? { artistName } : {}),
        ...(isMinor ? { guardian: { ...guardian, signature: guardianSignature.current.toDataURL() } } : {}),
      };
      onDone(await client.submit(payload));
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const fail = (err) => {
    setError(typeof err === 'string' ? new Error(err) : err);
    top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const renderField = (f, scope = { values: answers, set, prefix: '' }) => {
    const vals = scope.values;
    if (!visible(f, vals)) return null;
    const value = vals[f.id];
    const put = scope.set;
    const key = scope.prefix + f.id;
    const label = `${f.label}${f.required ? '' : ' (optional)'}`;
    switch (f.type) {
      case 'group': {
        const entries = value && value.length ? value : [{}];
        const r = f.repeat || { min: 1, max: 1, addLabel: 'Add another', itemLabel: f.label };
        return (
          <div key={key} className="space-y-3">
            {entries.map((_, i) => {
              const sc = entryScope(f, i);
              return (
                <fieldset key={i} className="rounded-xl border border-white/15 bg-white/5 p-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <legend className="font-semibold">{r.itemLabel} {entries.length > 1 ? i + 1 : ''}</legend>
                    {entries.length > Math.max(1, r.min) && (
                      <button type="button" className="text-sm underline text-white/60" onClick={() => setAnswers((a) => ({ ...a, [f.id]: (a[f.id] || []).filter((_, j) => j !== i) }))}>Remove</button>
                    )}
                  </div>
                  {f.fields.map((sub) => renderField(sub, sc))}
                </fieldset>
              );
            })}
            {entries.length < r.max && (
              <Button type="button" variant="secondary" onClick={() => setAnswers((a) => ({ ...a, [f.id]: [...(a[f.id] && a[f.id].length ? a[f.id] : [{}]), {}] }))}>+ {r.addLabel}</Button>
            )}
          </div>
        );
      }
      case 'boolean':
        return (
          <div key={key} className="py-2">
            <p className="text-sm text-white/90 mb-2">{label}</p>
            <YesNo name={key} value={value} onChange={(v) => put(f.id, v)} />
          </div>
        );
      case 'select':
        return (
          <Label key={key} label={label} hint={f.help}>
            <Select value={value || ''} onChange={(e) => put(f.id, e.target.value || undefined)} required={f.required}>
              <option value="">Choose…</option>
              {optionsFor(f, vals).map((o) => <option key={o} value={o}>{o}</option>)}
            </Select>
          </Label>
        );
      case 'multiselect':
        return (
          <fieldset key={key} className="py-1">
            <legend className="text-sm text-white/90 mb-2">{label}</legend>
            <div className="grid sm:grid-cols-2 gap-2">
              {optionsFor(f, vals).map((o) => {
                const checked = (value || []).includes(o);
                return (
                  <label key={o} className="flex items-center gap-2 text-sm bg-black/25 rounded-lg px-3 py-2 border border-white/10">
                    <input type="checkbox" checked={checked} onChange={() => put(f.id, checked ? value.filter((x) => x !== o) : [...(value || []), o])} />
                    {o}
                  </label>
                );
              })}
            </div>
          </fieldset>
        );
      case 'textarea':
        return (
          <Label key={key} label={label} hint={f.help}>
            <Textarea value={value || ''} onChange={(e) => put(f.id, e.target.value)} required={f.required} maxLength={f.maxLength || 2000} />
          </Label>
        );
      case 'date':
        return (
          <Label key={key} label={label}>
            <Input type="date" value={value || ''} onChange={(e) => put(f.id, e.target.value)} required={f.required} />
          </Label>
        );
      case 'number':
        return (
          <Label key={key} label={label}>
            <Input type="number" value={value ?? ''} onChange={(e) => put(f.id, e.target.value === '' ? undefined : Number(e.target.value))} required={f.required} />
          </Label>
        );
      case 'image':
        return (
          <Label key={key} label={label} hint={f.help || 'JPEG, PNG or WebP, up to 8 MB. iPhone photos are converted automatically.'}>
            <Input type="file" accept="image/*,.heic,.heif" onChange={(e) => upload(key, e.target.files?.[0], (k) => put(f.id, k))} />
            {uploading[key] && <span className="text-xs text-white/60">Uploading…</span>}
            {previews[key] && <img src={previews[key]} alt="Uploaded" className="mt-2 max-h-48 rounded-lg" />}
          </Label>
        );
      case 'product': {
        const list = products[f.productCategory || 'jewelry'];
        return (
          <Label key={key} label={label} hint={f.help}>
            <Select value={value ?? ''} onChange={(e) => put(f.id, e.target.value ? Number(e.target.value) : undefined)} required={f.required}>
              <option value="">{list ? (list.length ? 'Choose with your piercer…' : 'Nothing in stock right now') : 'Loading…'}</option>
              {(list || []).map((p) => (
                <option key={p.id} value={p.id}>{p.name}{p.details?.gauge ? ` · ${p.details.gauge}` : ''}{p.details?.length ? ` · ${p.details.length}` : ''}</option>
              ))}
            </Select>
          </Label>
        );
      }
      default:
        return (
          <Label key={key} label={label} hint={f.help}>
            <Input value={value || ''} onChange={(e) => put(f.id, e.target.value)} required={f.required} maxLength={f.maxLength || 200} />
          </Label>
        );
    }
  };

  return (
    <form onSubmit={submit} className="space-y-6" ref={top}>
      <ErrorBox error={error} />

      {stage === 'answers' && (<>
      {!editing && (
        <section className="space-y-3 rounded-xl border border-white/15 bg-white/5 p-4">
          <h2 className="text-xl font-semibold">Welcome back, {returning.firstName}</h2>
          <p className="text-white/80">We have your details on file (number ending {returning.phoneLast4}), so you don't need to fill them in again.</p>
          {returning.needsDateOfBirth && (
            <Label label="Date of birth" hint="We don't have this yet; it's needed for every form.">
              <Input type="date" value={person.dateOfBirth} onChange={(e) => setPerson({ ...person, dateOfBirth: e.target.value })} required />
            </Label>
          )}
          {checking ? (
            <div className="space-y-2">
              <ErrorBox error={checkError} />
              <Label label="To see your saved details, enter your date of birth">
                <div className="flex flex-wrap gap-2">
                  <Input type="date" className="!w-auto" value={checkDob} onChange={(e) => setCheckDob(e.target.value)} />
                  <Button type="button" onClick={showSaved} disabled={!checkDob}>Show my details</Button>
                  <Button type="button" variant="secondary" onClick={() => { setChecking(false); setEditing(true); }}>Type them in instead</Button>
                </div>
              </Label>
            </div>
          ) : (
          <div className="flex flex-wrap gap-3 text-sm">
            <button type="button" className="underline text-white/80" onClick={startUpdate}>Update my details</button>
            {onNotMe && <button type="button" className="underline text-white/60" onClick={onNotMe}>Not you? Start again</button>}
          </div>
          )}
        </section>
      )}

      {editing && (
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">{returning ? 'Update your details' : 'About you'}</h2>
        {returning && <p className="text-sm text-white/60">{prefilled ? 'These are the details we have. Change anything that is out of date.' : 'Fill in only what has changed; anything left empty stays as it is.'}</p>}
        <div className="grid sm:grid-cols-2 gap-3">
          <Label label="Full name"><Input value={person.name} onChange={(e) => setPerson({ ...person, name: e.target.value })} required={!returning} autoComplete="name" /></Label>
          <Label label="Mobile number"><PhoneInput value={person.phone} onChange={(v) => setPerson({ ...person, phone: v })} required /></Label>
          <Label label="Date of birth"><Input type="date" value={person.dateOfBirth} onChange={(e) => setPerson({ ...person, dateOfBirth: e.target.value })} required={!returning || returning.needsDateOfBirth} /></Label>
          <Label label="Email (optional)"><Input type="email" value={person.email} onChange={(e) => setPerson({ ...person, email: e.target.value })} autoComplete="email" /></Label>
        </div>
        <Label label="Address (optional)"><Input value={person.address} onChange={(e) => setPerson({ ...person, address: e.target.value })} autoComplete="street-address" /></Label>
        {!returning && (
          <>
            <Label label="How did you hear about us?">
              <Select value={person.heardAboutUs} onChange={(e) => setPerson({ ...person, heardAboutUs: e.target.value, ...(e.target.value !== 'friend-recommendation' ? { referralPhone: '' } : {}) })} required>
                <option value="">Choose…</option>
                {HEARD_ABOUT_US.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
              </Select>
            </Label>
            {person.heardAboutUs === 'friend-recommendation' && (
              <div className="space-y-2">
                <Label label="Your friend's mobile number" hint="If they're already a client of ours, you both get referral points after your visit.">
                  <PhoneInput value={person.referralPhone} onChange={(v) => setPerson({ ...person, referralPhone: v })} />
                </Label>
                {friend === 'checking' && <p className="text-sm text-white/60">Looking them up…</p>}
                {friend?.found && <p className="text-sm text-emerald-300">✓ {friend.name} is a client of ours. Not them? Check the number.</p>}
                {(friend?.found === false || friend?.error) && (
                  <div className="rounded-lg border border-amber-300/30 bg-amber-400/10 p-3 space-y-2">
                    <p className="text-sm text-amber-100">{friend.error || "We couldn't find a client with this number. Try another number your friend uses, or just type their name."}</p>
                    <Label label="Your friend's name (optional)"><Input value={person.referralName} maxLength={80} onChange={(e) => setPerson({ ...person, referralName: e.target.value })} /></Label>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </section>
      )}

      {schema.sections.map((s) => (
        <section key={s.id} className="space-y-3">
          <h2 className="text-xl font-semibold">{s.title}</h2>
          {s.description && <p className="text-sm text-white/70">{s.description}</p>}
          <div className="space-y-3">{s.fields.map((f) => renderField(f))}</div>
        </section>
      ))}

      <Button type="button" busy={busy} className="w-full py-3 text-base" onClick={continueToSign}>Continue</Button>
      </>)}

      {stage === 'check' && (
        <section className="space-y-4 rounded-2xl border border-amber-300/40 bg-amber-400/10 p-5">
          <h2 className="text-2xl font-semibold">Please hand the tablet to your artist</h2>
          <p className="text-white/80">A few answers need a quick check before you continue:</p>
          <ul className="list-disc pl-5 space-y-1">
            {flags.map((f) => <li key={f.field}>{f.label}{f.answer && f.field !== 'age' ? <span className="text-white/70">: {f.answer}</span> : ''}</li>)}
          </ul>
          {reviewers && !reviewers.pinSet ? (
            <div className="space-y-3">
              <p className="text-sm text-white/70">Your artist will go over these with you before you start.</p>
              <Button type="button" onClick={() => setStage('sign')}>Continue</Button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-white/70">Artist: check these with the client, then enter the studio PIN.</p>
              <div className="flex flex-wrap gap-3 items-end">
                {reviewers?.artists?.length > 0 && (
                  <Label label="Your name (optional)">
                    <Select className="!w-56" value={pick.userId} onChange={(e) => setPick({ ...pick, userId: e.target.value })}>
                      <option value="">Choose…</option>
                      {reviewers.artists.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                    </Select>
                  </Label>
                )}
                <Label label="Studio PIN">
                  <Input type="password" inputMode="numeric" autoComplete="off" maxLength={4} className="!w-28 tracking-widest" value={pick.pin} onChange={(e) => setPick({ ...pick, pin: e.target.value.replace(/\D/g, '').slice(0, 4) })} />
                </Label>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="success" busy={busy} disabled={pick.pin.length !== 4} onClick={approveCheck}>Approve and continue</Button>
                <Button type="button" variant="secondary" onClick={() => setStage('declined')}>Not today</Button>
                <Button type="button" variant="secondary" onClick={() => setStage('answers')}>Back to the answers</Button>
              </div>
            </div>
          )}
        </section>
      )}

      {stage === 'declined' && (
        <section className="space-y-3 text-center py-6">
          <h2 className="text-2xl font-semibold">Your artist will talk to you about this</h2>
          <p className="text-white/70">This form hasn't been signed. Please hand the tablet back to the front desk.</p>
          {onNotMe && <Button type="button" onClick={onNotMe}>Start over</Button>}
        </section>
      )}

      {stage === 'sign' && (<>
      {approval && <p className="rounded-lg bg-emerald-500/15 border border-emerald-400/30 px-4 py-3 text-sm">{approval.artist === 'an artist' ? 'Checked by your artist' : `Checked by ${approval.artist}`}. Please read the statements below and sign.</p>}
      {!approval && flags.length > 0 && !client.approve && <p className="rounded-lg bg-white/5 border border-white/10 px-4 py-3 text-sm">Your artist will go over a couple of your answers with you at the studio.</p>}
      <button type="button" className="text-sm underline text-white/60" onClick={() => { setStage('answers'); setApproval(null); }}>← Back to my answers</button>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Please read and accept</h2>
        <div className="space-y-2">
          {schema.acknowledgements.map((a) => (
            <label key={a.id} className="flex gap-3 text-sm bg-black/25 rounded-lg p-3 border border-white/10">
              <input
                type="checkbox"
                className="mt-1"
                checked={acks.includes(a.id)}
                onChange={() => setAcks((x) => (x.includes(a.id) ? x.filter((i) => i !== a.id) : [...x, a.id]))}
                required={a.required}
              />
              <span>{a.text}</span>
            </label>
          ))}
        </div>
        <Button variant="secondary" onClick={() => setAcks(schema.acknowledgements.map((a) => a.id))}>I have read and accept all of the above</Button>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Your choices</h2>
        {[['photo', schema.optIns.photo], ['social', schema.optIns.social], ['whatsapp', schema.optIns.whatsapp]].map(([k, text]) => (
          <label key={k} className="flex gap-3 text-sm">
            <input type="checkbox" className="mt-1" checked={optIns[k]} onChange={(e) => setOptIns({ ...optIns, [k]: e.target.checked })} />
            <span>{text}</span>
          </label>
        ))}
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Signature</h2>
        <SignaturePad ref={signature} label={`${person.name || returning?.firstName || 'Client'}: sign here`} />
        {isMinor && (
          <div className="space-y-3 rounded-xl border border-amber-300/40 bg-amber-400/10 p-4">
            <p className="text-sm text-amber-100">You are under 18, so a parent or legal guardian must fill this in and sign. Please bring their ID.</p>
            <div className="grid sm:grid-cols-3 gap-3">
              <Label label="Guardian's name"><Input value={guardian.name} onChange={(e) => setGuardian({ ...guardian, name: e.target.value })} required /></Label>
              <Label label="Relationship"><Input value={guardian.relationship} onChange={(e) => setGuardian({ ...guardian, relationship: e.target.value })} placeholder="Mother, father…" required /></Label>
              <Label label="Guardian's mobile"><PhoneInput value={guardian.phone} onChange={(v) => setGuardian({ ...guardian, phone: v })} required /></Label>
            </div>
            <SignaturePad ref={guardianSignature} label="Guardian: sign here" />
          </div>
        )}
      </section>

      <Button type="submit" busy={busy} className="w-full py-3 text-base">Sign and submit</Button>
      </>)}
    </form>
  );
}
