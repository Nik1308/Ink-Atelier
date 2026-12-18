import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { clientApi, day } from '../api';
import { ErrorBox } from '../components/ui';
import ConsentForm from '../consent/ConsentForm';
import { Shell } from './KioskPage';

/** A client's one-time link to fill their consent form at home before the appointment. */
export default function ConsentLinkPage() {
  const { token } = useParams();
  const client = useMemo(() => clientApi({ inviteToken: token }), [token]);
  const [view, setView] = useState(null);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);

  useEffect(() => {
    client.template().then(setView).catch(setError);
  }, [client]);

  if (done) {
    return (
      <Shell>
        <div className="text-center space-y-3 py-10">
          <h1 className="text-3xl font-bold">Thank you, {done.firstName}</h1>
          <p className="text-white/80">Your form is signed. See you at the studio{view?.serviceDate ? ` on ${day(view.serviceDate)}` : ''}.</p>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      {error && <ErrorBox error={error} />}
      {!view && !error && <p className="text-white/70">Loading your form…</p>}
      {view && (
        <div className="space-y-4">
          <h1 className="text-2xl font-bold">{view.template.title}</h1>
          <p className="text-white/70">
            Ink Atelier{view.serviceDate ? ` · appointment on ${day(view.serviceDate)}` : ''}{view.artistName ? ` with ${view.artistName}` : ''}
          </p>
          {view.client && (
            <p className="text-sm text-white/60">For {view.client.name} (number ending {view.client.phoneLast4}).</p>
          )}
          <ConsentForm
            template={view.template}
            client={client}
            initialClient={{}}
            returning={view.client ? { firstName: view.client.firstName, phoneLast4: view.client.phoneLast4, needsDateOfBirth: view.client.needsDateOfBirth, isMinor: view.client.isMinor, details: view.client.details } : null}
            serviceDate={view.serviceDate ? String(view.serviceDate).slice(0, 10) : undefined}
            artistName={view.artistName}
            onDone={setDone}
          />
        </div>
      )}
    </Shell>
  );
}
