import React, { useEffect, useMemo, useState } from 'react';
import { clientApi } from '../api';
import { Button, ErrorBox, Input, Label, Panel } from '../components/ui';
import PhoneInput, { phoneLooksValid } from '../components/PhoneInput';
import ConsentForm from '../consent/ConsentForm';

const TOKEN_KEY = 'inkatelier.kioskToken';
const readToken = () => {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
};

const FORMS = [
  { type: 'tattoo', title: 'Tattoo' },
  { type: 'piercing', title: 'Piercing' },
  { type: 'pmu', title: 'Permanent makeup' },
];

/**
 * Studio tablet. Registered once with a device token from Admin > Settings > Studio tablets;
 * after that clients pick a form, enter their number, fill it in and sign. No staff login stays open on it.
 */
export default function KioskPage() {
  const [token, setToken] = useState(readToken);
  const [step, setStep] = useState('choose');
  const [type, setType] = useState(null);
  const [template, setTemplate] = useState(null);
  const [phone, setPhone] = useState('');
  const [returning, setReturning] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const client = useMemo(() => clientApi({ kioskToken: token }), [token]);
  const [waiting, setWaiting] = useState(null);

  // The front desk can hand the tablet to a client: their form then waits here for them to tap Start.
  useEffect(() => {
    if (!token || step !== 'choose') return undefined;
    let live = true;
    const check = () => client.nextRequest().then((r) => { if (live) setWaiting(r && !r.none ? r : null); }).catch(() => {});
    check();
    const t = setInterval(check, 3000);
    return () => { live = false; clearInterval(t); };
  }, [token, step, client]);

  const reset = () => {
    setStep('choose'); setType(null); setTemplate(null); setPhone(''); setReturning(null); setResult(null); setError(null);
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    if (step !== 'done') return undefined;
    const t = setTimeout(reset, 20000);
    return () => clearTimeout(t);
  }, [step]);

  if (!token) return <Setup onSave={(t) => { try { localStorage.setItem(TOKEN_KEY, t); } catch {} setToken(t); }} />;

  const choose = async (t) => {
    setError(null);
    try {
      setTemplate(await client.template(t));
      setType(t);
      setStep('phone');
    } catch (e) {
      if (e.status === 401) { try { localStorage.removeItem(TOKEN_KEY); } catch {} setToken(''); }
      setError(e);
    }
  };

  const startWaiting = async () => {
    setError(null);
    try {
      const r = await client.openRequest(waiting.id);
      const t = await client.template(r.type);
      setTemplate(t); setType(r.type); setPhone(r.phone);
      setReturning(await client.lookup(r.phone));
      setWaiting(null);
      setStep('form');
      window.scrollTo(0, 0);
    } catch (e) { setWaiting(null); setError(e); }
  };

  const lookup = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      setReturning(await client.lookup(phone));
      setStep('form');
    } catch (err) {
      setError(err);
    }
  };

  return (
    <Shell>
      {step === 'choose' && (
        <div className="space-y-6 text-center">
          <h1 className="text-3xl font-bold">Welcome to Ink Atelier</h1>
          <ErrorBox error={error} />
          {waiting && (
            <div className="rounded-2xl border border-white/30 bg-white/10 px-6 py-8 space-y-4">
              <p className="text-2xl font-semibold">Hi {waiting.firstName || 'there'}!</p>
              <p className="text-white/80">Your {FORMS.find((f) => f.type === waiting.type)?.title.toLowerCase()} consent form is ready. Please fill it in now, before we begin.</p>
              <Button className="!h-auto !px-10 !py-4 !text-lg" onClick={startWaiting}>Start</Button>
            </div>
          )}
          <p className="text-white/70">{waiting ? 'Not you? Choose your form below.' : 'Choose your consent form to begin.'}</p>
          <div className="grid sm:grid-cols-3 gap-4">
            {FORMS.map((f) => (
              <button key={f.type} type="button" onClick={() => choose(f.type)}
                className="rounded-2xl bg-white/10 border border-white/20 hover:bg-white/20 px-6 py-10 text-xl font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white">
                {f.title}
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 'phone' && (
        <form onSubmit={lookup} className="space-y-5 max-w-md mx-auto">
          <h1 className="text-2xl font-bold">{template.title}</h1>
          <ErrorBox error={error} />
          <Label label="Your mobile number" hint="Visiting from abroad? Choose your country first. We use it to find your past visits and send your aftercare.">
            <PhoneInput large autoFocus value={phone} onChange={setPhone} required />
          </Label>
          <div className="flex gap-3">
            <Button variant="secondary" onClick={reset}>Back</Button>
            <Button type="submit" className="flex-1" disabled={!phoneLooksValid(phone)}>Continue</Button>
          </div>
        </form>
      )}

      {step === 'form' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-bold">{template.title}</h1>
            <Button variant="secondary" onClick={reset}>Start over</Button>
          </div>
          <ConsentForm
            key={`${type}-${phone}`}
            template={template}
            client={client}
            initialClient={{ phone }}
            returning={returning?.found ? returning : null}
            onNotMe={reset}
            onDone={(r) => { setResult(r); setStep('done'); window.scrollTo(0, 0); }}
          />
        </div>
      )}

      {step === 'done' && (
        <div className="text-center space-y-4 py-10">
          <h1 className="text-3xl font-bold">Thank you, {result.firstName}</h1>
          <p className="text-white/80">Your form is signed. Please hand the tablet back to the front desk.</p>
          {result.needsReview && <p className="text-amber-200">Your artist will go over a couple of your answers with you before you start.</p>}
          <Button onClick={reset}>Done</Button>
        </div>
      )}
    </Shell>
  );
}

function Setup({ onSave }) {
  const [value, setValue] = useState('');
  return (
    <Shell>
      <Panel title="Set up this tablet">
        <form onSubmit={(e) => { e.preventDefault(); if (value.trim()) onSave(value.trim()); }} className="space-y-4">
          <p className="text-sm text-white/75">
            In the admin, go to Settings, then Studio tablets, and register this device. Paste the code it shows here. The code is shown only once.
          </p>
          <Label label="Tablet code"><Input value={value} onChange={(e) => setValue(e.target.value)} autoComplete="off" /></Label>
          <Button type="submit">Save</Button>
        </form>
      </Panel>
    </Shell>
  );
}

export const Shell = ({ children }) => (
  <div className="min-h-screen bg-gradient-to-br from-black via-neutral-900 to-neutral-800 text-white">
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">{children}</div>
  </div>
);
