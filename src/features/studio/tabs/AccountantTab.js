import React, { useEffect, useState } from 'react';
import { API_BASE_URL } from '../../../shared/api/endpoints';
import { getAuthToken } from '../../../shared/utils/auth';
import { api, day, todayIndia } from '../api';
import { Button, ErrorBox, Input, Label, Notice, Panel } from '../components/ui';

const REPORTS = [
  ['sales-register', 'Sales register'],
  ['gstr1-b2cs', 'GSTR-1 B2C'],
  ['hsn-summary', 'HSN/SAC summary'],
  ['credit-notes', 'Credit notes'],
  ['payments-summary', 'Payments by method'],
  ['expense-register', 'Expense register'],
];

/** Monthly files for the accountant: sales, GST returns, credit notes, payments and expenses (owner only). */
export default function AccountantExports() {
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
