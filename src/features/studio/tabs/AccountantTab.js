import React, { useEffect, useState } from 'react';
import { API_BASE_URL } from '../../../shared/api/endpoints';
import { getAuthToken } from '../../../shared/utils/auth';
import { api, day, todayIndia } from '../api';
import { Button, ErrorBox, Notice, Panel } from '../components/ui';
import { DateRangePicker, RANGE } from '../components/DatePicker';

const REPORTS = [
  ['sales-register', 'Sales register', 'Every bill: number, date, client, taxable value, GST'],
  ['gstr1-b2cs', 'GSTR-1 B2C', 'Sales to consumers by GST rate, for the GSTR-1 return'],
  ['hsn-summary', 'HSN/SAC summary', 'Totals by HSN/SAC code, for the GSTR-1 return'],
  ['credit-notes', 'Credit notes', 'Cancelled bills and refunds'],
  ['payments-summary', 'Payments by method', 'Cash, UPI and card received'],
  ['expense-register', 'Expense register', 'Every expense, with GST on bills where entered'],
];

const PERIODS = [RANGE.month, RANGE.lastMonth, RANGE.quarter, RANGE.lastQuarter, RANGE.fy, RANGE.lastFy];

/** Files for the accountant for any period (a month, a quarter, the financial year): sales, GST, credit notes, payments, expenses. */
export default function AccountantExports() {
  const [period, setPeriod] = useState(() => { const [from, to] = RANGE.month.range(todayIndia()); return { from, to, preset: 'month' }; });
  const [error, setError] = useState(null);
  const [old, setOld] = useState(null); // the period's bills from the old system (in Zoho Books)
  const q = `from=${period.from}&to=${period.to}`;
  useEffect(() => { setOld(null); api.get(`/reports/accountant/old-system?${q}`).then(setOld).catch(() => {}); }, [q]);
  const download = async (kind) => {
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/reports/accountant/${kind}?${q}`, { headers: { Authorization: `Bearer ${getAuthToken()}` } });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || 'Could not download the report');
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = `${kind}-${period.from === period.to ? period.from : `${period.from}_to_${period.to}`}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e);
    }
  };
  return (
    <Panel title="Files for the accountant" actions={<DateRangePicker label="Period" presets={PERIODS} max={todayIndia()} maxDays={731} value={period} onChange={setPeriod} />}>
      <div className="space-y-3">
        <ErrorBox error={error} />
        {old?.invoices > 0 && (
          <Notice>
            {old.invoices} bill{old.invoices === 1 ? ' was' : 's were'} made in the old system in these dates{old.lastOldBill ? ` (up to ${day(old.lastOldBill)})` : ''}.
            They are in Zoho Books: download those from Zoho. The files below cover bills made in Studio OS. Expenses from both are in the expense register.
          </Notice>
        )}
        <ul className="divide-y divide-white/10">
          {REPORTS.map(([k, t, what]) => (
            <li key={k} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0"><div className="text-sm font-medium">{t}</div><div className="text-xs text-white/50">{what}</div></div>
              <Button size="sm" variant="secondary" onClick={() => download(k)}>Download CSV</Button>
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}
