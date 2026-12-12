import { type FormEvent, type ReactNode, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@clerk/react';
import { useQuery } from '@tanstack/react-query';
import { Check, Printer, ShieldCheck, X, Send } from 'lucide-react';
import { Alert, Empty, ErrorBox, Loading, PageHead, Pill, Shell } from '@/components/kit';
import { apiFetch, keys, useAction } from '@/lib/api';
import { fmtDate, roleLabel } from '@/lib/site';
import NotFound from '@/pages/not-found';

const money = (n: number) => `₹${(Math.round((n ?? 0) * 100) / 100).toLocaleString('en-IN')}`;
const yes = (v: boolean) => (v ? <span className="pill pill-green">Yes</span> : <span className="pill">No</span>);
const PAY_LABEL: Record<string, string> = { pending: 'Pending', received: 'Received from student', paid_out: 'Paid to tutor' };
const CLASS_STATUSES = ['requested', 'confirmed', 'completed', 'declined', 'cancelled'];

function Stat({ label, value, tone = '' }: { label: string; value: string | number; tone?: string }) {
  return <div className={`card stat ${tone}`}><span>{label}</span><strong>{value}</strong></div>;
}
function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: boolean }) {
  if (empty) return <Empty title="Nothing here yet" />;
  return <div className="card table-wrap"><table className="data"><thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
}

function Bill({ p, onClose }: { p: any; onClose: () => void }) {
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="row-between" style={{ marginBottom: 14 }}><h2>Bill</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <div className="bill">
          <div className="row-between"><strong style={{ fontSize: 20 }}>Class Avenue.</strong><span className="muted">{p.billNumber}</span></div>
          <p className="muted small">Date: {fmtDate(p.createdAt)}</p>
          <table>
            <tbody>
              <tr><td>Student / Parent</td><td>{p.studentName}</td></tr>
              <tr><td>Tutor</td><td>{p.tutorName}</td></tr>
              <tr><td>Amount paid</td><td>{money(p.amount)}</td></tr>
              <tr><td>Class Avenue fee (5%)</td><td>{money(p.platformFee)}</td></tr>
              <tr><td>Tutor share (95%)</td><td>{money(p.tutorShare)}</td></tr>
              <tr><td>Status</td><td>{PAY_LABEL[p.status] ?? p.status}</td></tr>
              {p.method && <tr><td>Method</td><td>{p.method}</td></tr>}
              {p.note && <tr><td>Note</td><td>{p.note}</td></tr>}
            </tbody>
          </table>
        </div>
        <button className="btn btn-primary btn-block" style={{ marginTop: 14 }} onClick={() => window.print()}><Printer size={16} />Print / save as PDF</button>
      </div>
    </div>
  );
}

function PaymentsTab({ data }: { data: any }) {
  const [bill, setBill] = useState<any>(null);
  const [payoutBill, setPayoutBill] = useState<any>(null);
  const [f, setF] = useState({ tutorId: '', studentProfileId: '', amount: '', method: '', status: 'received', note: '' });
  const [out, setOut] = useState({ tutorId: '', studentProfileId: '', amount: '', method: '', reference: '', note: '' });
  const [created, setCreated] = useState('');
  const [payoutCreated, setPayoutCreated] = useState('');
  const refresh = [keys.adminData];
  const add = useAction((v: any) => apiFetch('/admin/payments', { method: 'POST', body: JSON.stringify(v) }), refresh);
  const setStatus = useAction(({ id, status }: any) => apiFetch(`/admin/payments/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }), refresh);
  const shareBill = useAction((id: string) => apiFetch(`/admin/payments/${id}/share`, { method: 'POST' }), refresh);
  const addPayout = useAction((v: any) => apiFetch('/admin/tutor-payouts', { method: 'POST', body: JSON.stringify(v) }), refresh);
  const submit = (e: FormEvent) => {
    e.preventDefault(); setCreated('');
    add.mutate({ ...f, amount: Number(f.amount) }, { onSuccess: (r: any) => { setCreated(r.billNumber); setF({ ...f, amount: '', note: '' }); } });
  };
  const submitPayout = (e: FormEvent) => {
    e.preventDefault(); setPayoutCreated('');
    addPayout.mutate({ ...out, amount: Number(out.amount) }, { onSuccess: (r: any) => { setPayoutCreated(r.billNumber); setOut({ tutorId: '', studentProfileId: '', amount: '', method: '', reference: '', note: '' }); } });
  };
  return (
    <div className="stack">
      <section className="stack">
        <h2>1. Student / Parent Payments — Money Received</h2>
        <p className="muted">Record money received from students or parents. These bills are separate from tutor payment bills.</p>
        <form className="card form-card" onSubmit={submit}>
          <h3>Record money received</h3>
          <div className="field-row">
            <div className="field"><label>Student / Parent</label><select required value={f.studentProfileId} onChange={(e) => setF({ ...f, studentProfileId: e.target.value })}><option value="">Choose…</option>{data.students.map((s: any) => <option key={s.profileId} value={s.profileId}>{s.name}</option>)}</select></div>
            <div className="field"><label>Tutor</label><select required value={f.tutorId} onChange={(e) => setF({ ...f, tutorId: e.target.value })}><option value="">Choose…</option>{data.tutors.map((t: any) => <option key={t.tutorId} value={t.tutorId}>{t.name}</option>)}</select></div>
          </div>
          <div className="field-row">
            <div className="field"><label>Amount received (₹)</label><input required type="number" min="1" step="0.01" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /><small>5% Class Avenue fee and 95% tutor share are calculated.</small></div>
            <div className="field"><label>Payment status</label><select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{Object.entries(PAY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          </div>
          {Number(f.amount) > 0 && Number.isFinite(Number(f.amount)) && <div className="card form-card" style={{ padding: 14, marginTop: 4 }}>
            <strong>Payment split</strong>
            <div className="row-between" style={{ marginTop: 8 }}><span>Class Avenue (5%)</span><strong>{money(Math.round(Number(f.amount) * 0.05 * 100) / 100)}</strong></div>
            <div className="row-between"><span>Tutor share (95%)</span><strong>{money(Math.round(Number(f.amount) * 0.95 * 100) / 100)}</strong></div>
          </div>}
          <div className="field-row">
            <div className="field"><label>Payment method</label><input value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })} placeholder="UPI, Google Pay, bank…" /></div>
            <div className="field"><label>Note</label><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
          </div>
          {created && <Alert kind="ok"><Check size={16} />Saved student payment bill: {created}</Alert>}
          {add.isError && <Alert kind="error">{(add.error as Error).message}</Alert>}
          <button className="btn btn-primary" disabled={add.isPending}>{add.isPending ? 'Saving…' : 'Save received payment & create bill'}</button>
        </form>
        <h3>Student / Parent payment bills ({data.payments.length})</h3>
        <Table head={['Bill', 'Date', 'Student', 'Tutor', 'Received', 'Class Avenue 5%', 'Tutor 95%', 'Reference', 'Status', 'Bill actions']} empty={!data.payments.length}>
          {data.payments.map((p: any) => <tr key={p.id}>
            <td><strong>{p.billNumber}</strong></td><td>{fmtDate(p.createdAt)}</td><td>{p.studentName}</td><td>{p.tutorName}</td>
            <td>{money(p.amount)}</td><td>{money(p.platformFee)}</td><td>{money(p.tutorShare)}</td><td>{p.paymentReference || '—'}</td>
            <td><select className="input" style={{ minHeight: 36, padding: '4px 8px' }} value={p.status} onChange={(e) => setStatus.mutate({ id: p.id, status: e.target.value })}>{Object.entries(PAY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
            <td><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><button className="btn btn-soft btn-sm" onClick={() => setBill(p)}>View / print</button>{p.status !== 'pending' && <button className="btn btn-soft btn-sm" disabled={shareBill.isPending} onClick={() => shareBill.mutate(p.id)}>Share bill</button>}</div></td>
          </tr>)}
        </Table>
        {shareBill.isSuccess && <Alert kind="ok">Student bill shared in Class Avenue messages.</Alert>}
        {shareBill.isError && <Alert kind="error">{(shareBill.error as Error).message}</Alert>}
        {bill && <Bill p={bill} onClose={() => setBill(null)} />}
      </section>
      <hr />
      <section className="stack">
        <h2>2. Tutor Payments — Money Paid by Class Avenue</h2>
        <p className="muted">Record each actual transfer you make to a tutor. This creates a separate tutor payment bill and sends the tutor a Class Avenue message.</p>
        <form className="card form-card" onSubmit={submitPayout}>
          <h3>Record money paid to tutor</h3>
          <div className="field"><label>Tutor</label><select required value={out.tutorId} onChange={e => setOut({ ...out, tutorId: e.target.value })}><option value="">Choose tutor…</option>{data.tutors.map((t: any) => <option key={t.tutorId} value={t.tutorId}>{t.name}</option>)}</select></div>
          <div className="field"><label>Which student / parent's fees is this payment from?</label><select value={out.studentProfileId} onChange={e => setOut({ ...out, studentProfileId: e.target.value })}><option value="">General / multiple students</option>{data.students.map((s: any) => <option key={s.profileId} value={s.profileId}>{s.name}</option>)}</select><small>Select a student when this payout relates to their fees. Choose general/multiple if it covers several students.</small></div>
          <div className="field-row">
            <div className="field"><label>Amount paid (₹)</label><input required type="number" min="0.01" step="0.01" value={out.amount} onChange={e => setOut({ ...out, amount: e.target.value })} /></div>
            <div className="field"><label>Payment method</label><input required value={out.method} onChange={e => setOut({ ...out, method: e.target.value })} placeholder="UPI, Google Pay, bank…" /></div>
          </div>
          <div className="field"><label>Bank / UPI transaction reference</label><input value={out.reference} onChange={e => setOut({ ...out, reference: e.target.value })} placeholder="Optional transaction ID / UTR" /></div>
          <div className="field"><label>Note</label><input value={out.note} onChange={e => setOut({ ...out, note: e.target.value })} placeholder="For example: December classes" /></div>
          {payoutCreated && <Alert kind="ok"><Check size={16} />Tutor payment saved. Bill number: {payoutCreated}</Alert>}
          {addPayout.isError && <Alert kind="error">{(addPayout.error as Error).message}</Alert>}
          <button className="btn btn-primary" disabled={addPayout.isPending}>{addPayout.isPending ? 'Saving…' : 'Save tutor payment & create bill'}</button>
        </form>
        <h3>Tutor payment bills ({(data.tutorPayouts ?? []).length})</h3>
        <Table head={['Bill', 'Date', 'Tutor', 'Student fee source', 'Amount paid', 'Method', 'Reference', 'Note', 'Bill']} empty={!(data.tutorPayouts ?? []).length}>
          {(data.tutorPayouts ?? []).map((p: any) => <tr key={p.id}>
            <td><strong>{p.billNumber}</strong></td><td>{fmtDate(p.createdAt)}</td><td>{p.tutorName}</td><td>{p.studentName || "General / multiple students"}</td><td>{money(p.amount)}</td><td>{p.method}</td><td>{p.reference || '—'}</td><td>{p.note || '—'}</td>
            <td><button className="btn btn-soft btn-sm" onClick={() => setPayoutBill(p)}>View / print</button></td>
          </tr>)}
        </Table>
        {payoutBill && <div className="modal-back" onClick={() => setPayoutBill(null)}><div className="modal" onClick={e => e.stopPropagation()}>
          <div className="row-between" style={{ marginBottom: 14 }}><h2>Tutor payment bill</h2><button className="icon-btn" onClick={() => setPayoutBill(null)} aria-label="Close"><X size={18} /></button></div>
          <div className="bill"><div className="row-between"><strong style={{ fontSize: 20 }}>Class Avenue.</strong><span className="muted">{payoutBill.billNumber}</span></div>
            <p className="muted small">Date: {fmtDate(payoutBill.createdAt)}</p><table><tbody>
              <tr><td>Paid to tutor</td><td>{payoutBill.tutorName}</td></tr><tr><td>Student / parent fee source</td><td>{payoutBill.studentName || "General / multiple students"}</td></tr><tr><td>Amount paid</td><td>{money(payoutBill.amount)}</td></tr>
              <tr><td>Payment method</td><td>{payoutBill.method}</td></tr><tr><td>Transaction reference</td><td>{payoutBill.reference || '—'}</td></tr>
              <tr><td>Note</td><td>{payoutBill.note || '—'}</td></tr><tr><td>Status</td><td>Paid by Class Avenue</td></tr>
            </tbody></table></div>
          <button className="btn btn-primary btn-block" style={{ marginTop: 14 }} onClick={() => window.print()}><Printer size={16} />Print / save as PDF</button>
        </div></div>}
      </section>
    </div>
  );
}

function ClassesTab({ data }: { data: any }) {
  const upd = useAction(({ id, body }: any) => apiFetch(`/admin/classes/${id}`, { method: 'PATCH', body: JSON.stringify(body) }), [keys.adminData]);
  return (
    <div className="stack">
      <h2 style={{ fontSize: 19 }}>Class records</h2>
      <Table head={['Date', 'Tutor', 'Student', 'Subject', 'Type', 'Status', 'Attended']} empty={!data.classes.length}>
        {data.classes.map((c: any) => (
          <tr key={c.id}>
            <td>{fmtDate(c.createdAt)}</td><td>{c.tutorName}</td><td>{c.studentName}</td><td>{c.subject}</td><td>{c.isDemo ? <span className="pill pill-blue">Demo</span> : 'Class'}</td>
            <td><select className="input" style={{ minHeight: 36, padding: '4px 8px' }} value={c.status} onChange={(e) => upd.mutate({ id: c.id, body: { status: e.target.value } })}>{CLASS_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></td>
            <td><select className="input" style={{ minHeight: 36, padding: '4px 8px' }} value={c.attended === null ? '' : c.attended ? 'yes' : 'no'} onChange={(e) => e.target.value && upd.mutate({ id: c.id, body: { attended: e.target.value === 'yes' } })}><option value="">—</option><option value="yes">Attended</option><option value="no">Absent</option></select></td>
          </tr>
        ))}
      </Table>

    </div>
  );
}

function AttendanceRecordsTab({ data }: { data: any }) {
  return (
    <div className="stack">
      <h2 style={{ fontSize: 19 }}>Attendance records</h2>
      <p className="muted">Attendance submitted by tutors and confirmation from students or parents. Use these records to review class time and pending confirmations.</p>
      <Table head={['Class date', 'Tutor', 'Student / Parent', 'Subject', 'Start time', 'End time', 'Duration', 'Confirmation']} empty={!data.classes.some((c: any) => c.attendanceDate || c.attendanceStartTime || c.attendanceEndTime)}>
        {data.classes.filter((c: any) => c.attendanceDate || c.attendanceStartTime || c.attendanceEndTime).map((c: any) => (
          <tr key={c.id}>
            <td>{c.attendanceDate || '—'}</td><td>{c.tutorName}</td><td>{c.studentName}</td><td>{c.subject}</td>
            <td>{c.attendanceStartTime || '—'}</td><td>{c.attendanceEndTime || '—'}</td>
            <td>{c.attended === true ? `${Math.floor((c.durationMinutes || 0) / 60)} hr ${(c.durationMinutes || 0) % 60} min` : '—'}</td>
            <td>{c.attendanceConfirmed ? <span className="pill pill-green">Confirmed by student / parent</span> : <span className="pill pill-blue">Pending confirmation</span>}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}

function IssueCard({ i }: { i: any }) {
  const [note, setNote] = useState(i.adminNote ?? '');
  const upd = useAction((status: string) => apiFetch(`/admin/issues/${i.id}`, { method: 'PATCH', body: JSON.stringify({ status, adminNote: note }) }), [keys.adminData]);
  return (
    <div className="card item"><div className="item-body">
      <div className="row-between"><h3>{i.subject}</h3><Pill status={i.status} /></div>
      <p className="muted small">{i.reporterName} ({roleLabel(i.reporterRole)}) · {fmtDate(i.createdAt)}</p>
      {i.details && <p>{i.details}</p>}
      <textarea className="input" placeholder="Your reply / what you did (the user is notified)" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="item-actions">
        {i.status === 'open' ? <button className="btn btn-green btn-sm" disabled={upd.isPending} onClick={() => upd.mutate('resolved')}>Mark resolved</button> : <button className="btn btn-ghost btn-sm" disabled={upd.isPending} onClick={() => upd.mutate('open')}>Reopen</button>}
      </div>
    </div></div>
  );
}

function ContactDetailsTab() {
  const q = useQuery<any>({ queryKey: ['admin-contact-details'], queryFn: () => apiFetch('/admin/contact-details'), retry: false });
  const [f, setF] = useState({ phone: '', email: '', whatsapp: '', instagram: '' });
  useEffect(() => { if (q.data) setF(q.data); }, [q.data]);
  const save = useAction((v: typeof f) => apiFetch('/admin/contact-details', { method: 'PATCH', body: JSON.stringify(v) }), [['admin-contact-details']]);
  if (q.isLoading) return <Loading count={1} />;
  if (q.isError) return <ErrorBox message="Could not load contact details." retry={() => q.refetch()} />;
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(f); };
  return <form className="card form-card" onSubmit={submit}>
    <h2 style={{ fontSize: 19 }}>Public Contact Details</h2>
    <p className="muted">Edit the public contact details here. Every field is optional. Leave a field blank if you do not want it displayed.</p>
    <div className="field"><label>Phone number (optional)</label><input value={f.phone} onChange={e => setF({...f, phone:e.target.value})} placeholder="+91..." /></div>
    <div className="field"><label>Support email (optional)</label><input type="email" value={f.email} onChange={e => setF({...f, email:e.target.value})} /></div>
    <div className="field"><label>WhatsApp number (optional)</label><input value={f.whatsapp} onChange={e => setF({...f, whatsapp:e.target.value})} placeholder="91..." /></div>
    <div className="field"><label>Instagram username (optional)</label><input value={f.instagram} onChange={e => setF({...f, instagram:e.target.value.replace(/^@/, '')})} placeholder="Class Avenue..." /></div>
    {save.isSuccess && <Alert kind="ok"><Check size={16} />Contact details saved successfully.</Alert>}
    {save.isError && <Alert kind="error">{(save.error as Error).message}</Alert>}
    <button className="btn btn-primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save contact details'}</button>
  </form>;
}


function PaymentMethodsTab() {
  type Method = { id: string; name: string; instructions: string; upiId?: string; qrCodeDataUrl?: string; enabled: boolean };
  const q = useQuery<{ methods: Method[] }>({ queryKey: ['admin-payment-methods'], queryFn: () => apiFetch('/admin/payment-methods'), retry: false });
  const [methods, setMethods] = useState<Method[]>([]);
  useEffect(() => { if (q.data) setMethods(q.data.methods); }, [q.data]);
  const save = useAction((v: Method[]) => apiFetch('/admin/payment-methods', { method: 'PUT', body: JSON.stringify({ methods: v }) }), [['admin-payment-methods']]);
  if (q.isLoading) return <Loading count={1} />;
  if (q.isError) return <ErrorBox message="Could not load payment methods." retry={() => q.refetch()} />;
  const update = (index: number, patch: Partial<Method>) => setMethods(current => current.map((m, i) => i === index ? { ...m, ...patch } : m));
  const add = () => setMethods(current => [...current, { id: `custom-${Date.now()}`, name: '', instructions: '', upiId: '', enabled: false }]);
  const remove = (index: number) => setMethods(current => current.filter((_, i) => i !== index));
  return <div className="stack">
    <div className="card form-card">
      <h2 style={{ fontSize: 19 }}>Payment methods shown to students</h2>
      <p className="muted">Edit names and instructions here. Only enabled methods appear on the student Pay Fees page. Keep methods disabled until you are ready to accept payments.</p>
      {methods.map((m, i) => <div key={m.id} className="card form-card" style={{ marginBottom: 12 }}>
        <div className="row-between"><strong>Payment method {i + 1}</strong><button type="button" className="btn btn-ghost btn-sm" onClick={() => remove(i)}>Remove</button></div>
        <label className="check"><input type="checkbox" checked={m.enabled} onChange={e => update(i, { enabled: e.target.checked })} />Show this payment method to students</label>
        <div className="field"><label>Method name</label><input value={m.name} onChange={e => update(i, { name: e.target.value })} placeholder="Google Pay / UPI, Bank transfer…" /></div>
        {(m.id === "upi" || /upi|google pay/i.test(m.name)) && <><div className="field"><label>💳 UPI ID</label><input value={m.upiId ?? ""} onChange={e => update(i, { upiId: e.target.value.trim() })} placeholder="yourname@okaxis" autoCapitalize="none" /></div><div className="field"><label>📷 UPI QR code (image)</label><input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => { const file = e.target.files?.[0]; if (!file) return; if (file.size > 200 * 1024) { e.currentTarget.value = ""; alert("Please choose an image smaller than 200 KB."); return; } const reader = new FileReader(); reader.onload = () => update(i, { qrCodeDataUrl: String(reader.result) }); reader.readAsDataURL(file); }} /><small>Upload a clear PNG, JPG or WEBP image up to 200 KB. It will appear on the student Pay Fees page.</small>{m.qrCodeDataUrl && <div className="stack"><img src={m.qrCodeDataUrl} alt="UPI QR code preview" style={{ width: 180, maxWidth: "100%", borderRadius: 10, border: "1px solid var(--border)" }} /><button type="button" className="btn btn-ghost btn-sm" onClick={() => update(i, { qrCodeDataUrl: "" })}>Remove QR code</button></div>}</div></>}<div className="field"><label>📝 Payment details and instructions</label><textarea value={m.instructions} onChange={e => update(i, { instructions: e.target.value })} placeholder="Add bank details or payment instructions here…" /></div>
      </div>)}
      <button type="button" className="btn btn-soft" onClick={add}>Add payment method</button>
      {save.isSuccess && <Alert kind="ok"><Check size={16} />Payment methods saved.</Alert>}
      {save.isError && <Alert kind="error">{(save.error as Error).message}</Alert>}
      <button className="btn btn-primary" disabled={save.isPending || methods.length > 20} onClick={() => save.mutate(methods)}>{save.isPending ? 'Saving…' : 'Save payment methods'}</button>
    </div>
  </div>;
}

function RazorpaySettingsTab() {
  type Settings = { enabled: boolean; requestedEnabled: boolean; mode: 'test' | 'live'; credentialsConfigured: boolean; platformFeePercent: number };
  const q = useQuery<Settings>({ queryKey: ['admin-razorpay-settings'], queryFn: () => apiFetch('/admin/razorpay-settings'), retry: false });
  const [enabled, setEnabled] = useState(false);
  const [mode, setMode] = useState<'test' | 'live'>('test');
  useEffect(() => { if (q.data) { setEnabled(q.data.requestedEnabled); setMode(q.data.mode); } }, [q.data]);
  const save = useAction((v: { enabled: boolean; mode: 'test' | 'live' }) => apiFetch('/admin/razorpay-settings', { method: 'PUT', body: JSON.stringify(v) }), [['admin-razorpay-settings']]);
  if (q.isLoading) return <Loading count={1} />;
  if (q.isError) return <ErrorBox message="Could not load Razorpay settings." retry={() => q.refetch()} />;
  return <div className="card form-card">
    <h2 style={{ fontSize: 19 }}>Razorpay – future online payments</h2>
    <p className="muted">Prepared for future connection. Your existing manual payment records and payment methods continue to work.</p>
    {q.data?.credentialsConfigured ? <Alert kind="ok"><Check size={16} />Razorpay server credentials are present.</Alert> : <Alert kind="info">Not connected yet. Add the selected mode's RAZORPAY_TEST_KEY_ID / RAZORPAY_TEST_KEY_SECRET or RAZORPAY_LIVE_KEY_ID / RAZORPAY_LIVE_KEY_SECRET privately in Render → Class Avenue → Environment. Never put a secret key in this page or GitHub.</Alert>}
    <div className="field"><label>Gateway mode</label><select value={mode} onChange={e => setMode(e.target.value as 'test' | 'live')}><option value="test">Test mode</option><option value="live">Live mode</option></select></div>
    <label className="check"><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} />Enable Razorpay when credentials are configured</label>
    <p className="muted small">Class Avenue platform fee remains 5%. Online checkout is available only after you add the correct private gateway keys and enable this setting. In Razorpay Dashboard, add webhook URL https://Class Avenue-d3dp.onrender.com/api/webhooks/razorpay and subscribe to payment.captured. Use a matching RAZORPAY_TEST_WEBHOOK_SECRET or RAZORPAY_LIVE_WEBHOOK_SECRET in Render.</p>
    {save.isSuccess && <Alert kind="ok"><Check size={16} />Razorpay settings saved.</Alert>}
    {save.isError && <Alert kind="error">{(save.error as Error).message}</Alert>}
    <button className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate({ enabled, mode })}>{save.isPending ? 'Saving…' : 'Save Razorpay settings'}</button>
  </div>;
}

function PushSetupTab() {
  const status = useQuery<{ configured: boolean }>({
    queryKey: ['admin-push-key-status'],
    queryFn: () => apiFetch('/admin/push-key-status'),
    retry: false,
  });
  const [keys, setKeys] = useState<{ publicKey: string; privateKey: string; subject: string; warning: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const generate = async () => {
    setBusy(true); setError('');
    try {
      const result = await apiFetch<{ publicKey: string; privateKey: string; subject: string; warning: string }>('/admin/push-keys/generate', { method: 'POST' });
      setKeys(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not generate keys.');
    } finally { setBusy(false); }
  };
  if (status.isLoading) return <Loading count={1} />;
  return <div className="card form-card">
    <h2 style={{ fontSize: 19 }}>Tutor phone notifications</h2>
    <p className="muted">This free setup uses browser push notifications. No paid notification provider is needed.</p>
    {status.data?.configured
      ? <Alert kind="ok"><Check size={16} />Push keys are configured on the server.</Alert>
      : <Alert kind="info">Push keys are not configured yet. Generate them once, then add them privately to Render.</Alert>}
    {!status.data?.configured && !keys && <button className="btn btn-primary" disabled={busy} onClick={generate}>{busy ? 'Generating…' : 'Generate secure keys'}</button>}
    {error && <Alert kind="error">{error}</Alert>}
    {keys && <>
      <Alert kind="info">{keys.warning}</Alert>
      <div className="field"><label>VAPID_PUBLIC_KEY</label><textarea readOnly value={keys.publicKey} /></div>
      <div className="field"><label>VAPID_PRIVATE_KEY (keep secret)</label><textarea readOnly value={keys.privateKey} /></div>
      <div className="field"><label>VAPID_SUBJECT</label><input readOnly value={keys.subject} /></div>
      <p className="muted small">Add these three values in Render → Class Avenue web service → Environment. Do not paste the private key into ChatGPT or GitHub.</p>
    </>}
  </div>;
}

function ExperienceCertificatesTab({ tutors, onUpdated }: { tutors: any[]; onUpdated: () => void }) {
  const approve = useAction((id: string) => apiFetch(`/admin/tutors/${id}/certificate`, { method: "PATCH" }), []);
  const eligible = tutors.filter((t: any) => t.hoursTaught >= 100);
  return <div className="stack">
    <p className="muted">Tutors appear here after completing 100 verified teaching hours. Approve a certificate to make it available in their profile.</p>
    <Table head={["Tutor", "Teaching hours", "Certificate", "Action"]} empty={!eligible.length}>
      {eligible.map((t: any) => <tr key={t.tutorId}>
        <td><strong>{t.name}</strong><div className="muted small">{[t.city, t.state].filter(Boolean).join(", ")}</div></td>
        <td>{t.hoursTaught} / 100</td>
        <td>{t.certificateIssuedAt ? <Pill status="approved" /> : <Pill status="pending" />}</td>
        <td>{t.certificateIssuedAt ? <span className="muted small">Issued {fmtDate(t.certificateIssuedAt)}</span> : <button className="btn btn-primary btn-sm" disabled={approve.isPending} onClick={() => approve.mutate(t.tutorId, { onSuccess: onUpdated })}>Approve certificate</button>}</td>
      </tr>)}
    </Table>
    {approve.isError && <Alert kind="error">{(approve.error as Error).message}</Alert>}
  </div>;
}

function AdminMessagesTab({ data }: { data: any }) {
  const people = [
    ...data.students.map((p: any) => ({ id: p.profileId, name: p.name, role: p.role })),
    ...data.tutors.map((p: any) => ({ id: p.profileId, name: p.name, role: 'tutor' })),
  ];
  const q = useQuery<any[]>({ queryKey: keys.messages, queryFn: () => apiFetch('/messages'), refetchInterval: 15000, retry: false });
  const [selected, setSelected] = useState('');
  const [body, setBody] = useState('');
  const send = useAction((v: any) => apiFetch('/messages', { method: 'POST', body: JSON.stringify(v) }), [keys.messages]);
  const current = people.find((p) => p.id === selected);
  const thread = (q.data ?? []).filter((m: any) => m.partnerProfileId === selected).slice().reverse();
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox message="Could not open admin messages. Make sure the admin account has completed its Class Avenue profile." retry={() => q.refetch()} />;
  return <div className="stack">
    <div className="card form-card">
      <h2 style={{ fontSize: 19 }}>Message a student or tutor</h2>
      <p className="muted">Choose a person to start a private in-app conversation. They will receive a Class Avenue message notification.</p>
      <div className="field"><label>Choose student / parent / tutor</label>
        <select value={selected} onChange={(e) => setSelected(e.target.value)}>
          <option value="">Select a person…</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name} · {roleLabel(p.role)}</option>)}
        </select>
      </div>
      {current && <>
        <div className="card chat-pane">
          <strong>Conversation with {current.name}</strong>
          <div className="bubbles" style={{ minHeight: 180 }}>
            {thread.length ? thread.map((m: any) => <div key={m.id} className={`bubble ${m.fromMe ? 'me' : ''}`}>{m.body}<small>{fmtDate(m.createdAt)}</small></div>) : <p className="muted small">No messages yet. Send the first message below.</p>}
          </div>
          <form className="row" style={{ flexWrap: 'nowrap' }} onSubmit={(e) => { e.preventDefault(); if (!body.trim()) return; send.mutate({ toProfileId: selected, body }, { onSuccess: () => { setBody(''); q.refetch(); } }); }}>
            <input className="input grow" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a message…" maxLength={2000} />
            <button className="btn btn-primary" disabled={send.isPending || !body.trim()}><Send size={16} />Send</button>
          </form>
          {send.isError && <Alert kind="error">{(send.error as Error).message}</Alert>}
        </div>
      </>}
      {!current && <Empty title="Choose someone to message" body="You can contact any student, parent or tutor from this list." />}
    </div>
  </div>;
}

function ChatRecordsTab() {
  const q = useQuery<any[]>({ queryKey: ['admin-chat-records'], queryFn: () => apiFetch('/admin/chat-records'), refetchInterval: 30000, retry: false });
  const [find, setFind] = useState('');
  const [selected, setSelected] = useState('');
  const messages = q.data ?? [];
  const conversations = useMemo(() => {
    const map = new Map<string, any>();
    messages.forEach((m) => {
      const key = [m.fromProfileId, m.toProfileId].sort().join(':');
      const row = map.get(key) ?? { id: key, aId: m.fromProfileId, bId: m.toProfileId, aName: m.fromName, aRole: m.fromRole, bName: m.toName, bRole: m.toRole, items: [] };
      row.items.push(m);
      map.set(key, row);
    });
    return [...map.values()].sort((a, b) => b.items[b.items.length - 1].createdAt.localeCompare(a.items[a.items.length - 1].createdAt));
  }, [messages]);
  const filtered = conversations.filter((c) => `${c.aName} ${c.bName}`.toLowerCase().includes(find.trim().toLowerCase()));
  const current = conversations.find((c) => c.id === selected);
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox message="Could not load chat records." retry={() => q.refetch()} />;
  return <div className="stack">
    <div className="card form-card">
      <h2 style={{ fontSize: 19 }}>Student–tutor chat history</h2>
      <p className="muted">Read-only records of in-app messages, available to the admin for reviewing reported problems. Messages are shown with their original timestamps.</p>
      <div className="field"><label>Search by either person's name</label><input className="input" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search student or tutor…" /></div>
      {filtered.length ? <div className="stack">
        {filtered.map((c) => <button type="button" key={c.id} className={`card item ${selected === c.id ? 'unread' : ''}`} style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }} onClick={() => setSelected(c.id)}>
          <div className="item-body"><strong>{c.aName} ({roleLabel(c.aRole)}) ↔ {c.bName} ({roleLabel(c.bRole)})</strong><span className="muted small">{c.items.length} messages · Last: {fmtDate(c.items[c.items.length - 1].createdAt)}</span></div>
        </button>)}
      </div> : <Empty title="No chat records found" body="Conversations appear here after users exchange in-app messages." />}
    </div>
    {current && <div className="card form-card">
      <div className="row-between"><strong>{current.aName} ↔ {current.bName}</strong><button className="btn btn-ghost btn-sm" onClick={() => setSelected('')}>Close</button></div>
      <p className="muted small">Read-only conversation · {current.items.length} messages</p>
      <div className="bubbles" style={{ minHeight: 180 }}>
        {current.items.slice().sort((a: any,b: any) => a.createdAt.localeCompare(b.createdAt)).map((m: any) => <div key={m.id} className={`bubble ${m.fromProfileId === current.aId ? 'me' : ''}`}><strong>{m.fromName}</strong><div>{m.body}</div><small>{fmtDate(m.createdAt)}</small></div>)}
      </div>
    </div>}
  </div>;
}



function RecognitionRecordsTab() {
  const q = useQuery<any[]>({ queryKey: ['admin-recognition-records'], queryFn: () => apiFetch('/admin/recognition/records'), refetchInterval: 30000, retry: false });
  const [find, setFind] = useState('');
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox message="Could not load student and tutor achievement records." retry={() => q.refetch()} />;
  const rows = (q.data ?? []).filter(p => p.name.toLowerCase().includes(find.trim().toLowerCase()));
  return <div className="stack">
    <p className="muted">Full achievement records for students, parents and tutors, including class totals, tutor hours, issued awards and student sticker collections.</p>
    <input className="input" placeholder="Search a student or tutor…" value={find} onChange={e => setFind(e.target.value)} />
    {rows.map(person => <div className="card form-card" key={person.profileId}>
      <div className="row-between"><div><strong>{person.name}</strong><div className="muted small">{roleLabel(person.role)}</div></div><Pill status="approved" /> <span className="muted small">{person.completedClasses} classes</span></div>
      {person.role === 'tutor' && <div className="stat-grid"><Stat label="Teaching hours" value={Number(person.teachingHours).toFixed(1)} /><Stat label="Active months" value={person.activeMonths} /></div>}
      <div className="stat-grid"><Stat label="Achievements" value={person.achievements.length} /><Stat label="Student stickers" value={person.stickerCount} /></div>
      <h4>Achievements & certificates</h4>
      {person.achievements.length ? person.achievements.map((a: any) => <div className="row-between" key={a.id}><span>{a.title}</span><span className="muted small">{a.status === 'issued' ? `Issued ${fmtDate(a.issuedAt)}` : 'Awaiting approval'}</span></div>) : <p className="muted small">No achievements earned yet.</p>}
      {person.role !== 'tutor' && <><h4>Sticker collection</h4>{person.stickers.length ? <div className="chips">{person.stickers.map((sticker: any, i: number) => <span className="chip" key={sticker.stickerCode + i}>{sticker.collection} · {sticker.stickerCode.split('-')[1]}</span>)}</div> : <p className="muted small">No stickers collected yet.</p>}</>}
    </div>)}
    {!rows.length && <Empty title="No matching accounts" body="Try another name." />}
  </div>;
}

function RecognitionTab() {
  const q = useQuery<any[]>({ queryKey: ['admin-recognition'], queryFn: () => apiFetch('/admin/recognition'), refetchInterval: 30000, retry: false });
  const issue = useAction((id: string) => apiFetch(`/admin/recognition/${id}/issue`, { method: 'PATCH' }), [['admin-recognition']]);
  if (q.isLoading) return <Loading count={1} />;
  if (q.isError) return <ErrorBox message="Could not load achievements. Please refresh." retry={() => q.refetch()} />;
  const rows = q.data ?? [];
  const pending = rows.filter(a => a.status === 'pending');
  return <div className="stack">
    <div className="stat-grid">
      <Stat label="Pending certificates / badges" value={pending.length} tone="accent" />
      <Stat label="Already approved" value={rows.filter(a => a.status === 'issued').length} />
    </div>
    <p className="muted">Review each earned milestone. Approving it records the issue date and sends the user a Class Avenue notification.</p>
    <Table head={['User','Role','Achievement','Reward','Eligible','Status','Action']} empty={!rows.length}>
      {rows.map(a => <tr key={a.id}>
        <td><strong>{a.name}</strong></td><td>{roleLabel(a.role)}</td><td>{a.title}</td>
        <td>{a.certificateType === 'badge' ? 'Badge' : a.certificateType === 'badge+appreciation+experience' ? 'Badge + Appreciation + Experience certificate' : a.certificateType === 'badge+appreciation' ? 'Badge + Appreciation certificate' : a.certificateType === 'appreciation+experience' ? 'Appreciation + Experience certificate' : a.certificateType === 'badge' ? 'Badge' : 'Appreciation certificate'}</td>
        <td>{fmtDate(a.earnedAt)}</td><td>{a.status === 'issued' ? <Pill status="approved" /> : <Pill status="pending" />}</td>
        <td>{a.status === 'issued' ? <span className="muted small">Issued {fmtDate(a.issuedAt)}</span> : <button className="btn btn-primary btn-sm" disabled={issue.isPending} onClick={() => issue.mutate(a.id)}>Approve & issue</button>}</td>
      </tr>)}
    </Table>
    {issue.isError && <Alert kind="error">{(issue.error as Error).message}</Alert>}
  </div>;
}


function FeedbackReportsTab() {
  const q = useQuery<any[]>({ queryKey: ['admin-feedback-reports'], queryFn: () => apiFetch('/admin/feedback-reports'), refetchInterval: 30000, retry: false });
  const clear = useAction((id: string) => apiFetch(`/admin/feedback-reports/${id}/clear`, { method: 'PATCH' }), [['admin-feedback-reports']]);
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox message="Could not load reported reviews." retry={() => q.refetch()} />;
  return <div className="stack">
    <p className="muted">Reported reviews are listed here for admin review. Clearing a report removes its reported status; it does not delete the review.</p>
    {q.data?.length ? q.data.map(row => <div className="card item" key={row.id}>
      <div className="item-body"><strong>Reported review</strong><p>{row.review || 'No written comment'}</p><p className="muted small">Reason: {row.reportReason}</p><p className="muted small">Reported {fmtDate(row.reportedAt)}</p>
        <button className="btn btn-soft btn-sm" disabled={clear.isPending} onClick={() => clear.mutate(row.id)}>Mark reviewed</button>
      </div>
    </div>) : <Empty title="No reported reviews" body="Reports from students and tutors will appear here." />}
    {clear.isError && <Alert kind="error">{(clear.error as Error).message}</Alert>}
  </div>;
}

function OfflineOpportunitiesTab() {
 const q=useQuery<any>({queryKey:['admin-offline-opportunity'],queryFn:()=>apiFetch('/admin/offline-opportunity'),retry:false});
 const [f,setF]=useState<any>(null);
 useEffect(()=>{if(q.data)setF(q.data.offer);},[q.data]);
 const save=useAction((v:any)=>apiFetch('/admin/offline-opportunity',{method:'PATCH',body:JSON.stringify(v)}),[['admin-offline-opportunity']]);
 if(q.isLoading||!f)return <Loading />;
 if(q.isError)return <ErrorBox message="Could not load offline opportunities." retry={()=>q.refetch()}/>;
 const fields:[string,string][]=[['title','Offer title'],['location','Centre location'],['subjects','Subjects'],['qualifications','Qualifications'],['workHours','Working hours'],['compensation','Salary / payment'],['vacancies','Number of vacancies'],['joiningDate','Expected joining date'],['deadline','Application deadline'],['contactNote','Additional note']];
 return <div className="stack"><form className="card form-card" onSubmit={e=>{e.preventDefault();save.mutate(f);}}>
 <h2 style={{fontSize:19}}>Class Avenue Offline Tutor Opportunities</h2><p className="muted">Prepare the job offer privately. Tutors cannot see it until you publish it.</p>
 {fields.map(([k,label])=><div className="field" key={k}><label>{label}</label><input value={f[k]??''} onChange={e=>setF({...f,[k]:e.target.value})}/></div>)}
 <div className="field"><label>Job description</label><textarea rows={5} value={f.description??''} onChange={e=>setF({...f,description:e.target.value})}/></div>
 <label className="check"><input type="checkbox" checked={!!f.published} onChange={e=>setF({...f,published:e.target.checked})}/>Publish offer and show it to tutors</label>
 {save.isSuccess&&<Alert kind="ok"><Check size={16}/>Offline opportunity saved.</Alert>}{save.isError&&<Alert kind="error">{(save.error as Error).message}</Alert>}
 <button className="btn btn-primary" disabled={save.isPending}>{save.isPending?'Saving…':'Save offline opportunity'}</button></form>
 <div className="card form-card"><h3>Applications received ({q.data?.applications?.length??0})</h3>{q.data?.applications?.length?q.data.applications.map((a:any)=><div className="card form-card" key={a.profileId} style={{marginBottom:10}}><div className="row-between"><strong>{a.name}</strong><Pill status={a.status}/></div><p className="muted small">{[a.city,a.state].filter(Boolean).join(', ')} · Applied {fmtDate(a.appliedAt)}</p><p><strong>Phone:</strong> {a.phone||'—'} · <strong>Email:</strong> {a.email||'—'}</p><p><strong>Qualification:</strong> {a.qualification||'—'}</p><p><strong>Experience:</strong> {a.experience||'—'}</p><p><strong>Availability:</strong> {a.availability||'—'}</p>{a.note&&<p><strong>Other details:</strong> {a.note}</p>}{a.cvData&&<a className="btn btn-soft btn-sm" href={a.cvData} download={a.cvName||'tutor-cv'}>Download CV: {a.cvName||'CV'}</a>}</div>):<p className="muted">No applications yet.</p>}</div></div>;
}

function TestDataCleanupTab() {
  const [result, setResult] = useState<any>(null);
  const cleanup = useAction(() => apiFetch('/admin/cleanup-hannath-test-data', { method: 'POST' }), [keys.adminData, keys.messages]);
  const runCleanup = () => {
    if (!window.confirm('Permanently remove the test activity belonging to Student Hannath and Tutor Hannath K M? This includes student requirements and their applications, class and demo records between these accounts, their exchanged messages, and their in-app notifications. Both accounts, profiles, payments, bills, certificates, achievements and all other users’ records will be kept.')) return;
    setResult(null);
    cleanup.mutate(undefined as never, { onSuccess: (data: any) => setResult(data) });
  };
  return <section className="stack">
    <h2>Remove Hannath test activity</h2>
    <p className="muted">This targets exactly the Student account named Hannath and the Tutor account named Hannath K M. It removes all requirements created by Student Hannath and applications to those requirements, class and demo records between these two accounts, messages exchanged between them, and notifications stored for these two accounts. Both accounts and profiles stay active. Payments, bills, certificates, achievements and other users’ records are not deleted.</p>
    {result && <Alert kind="ok"><Check size={16}/>Removed {result.removedRequirements} requirement(s), {result.removedApplications} application(s), {result.removedClassRecords} class record(s), {result.removedDemoRequests} demo request(s), {result.removedMessages} message(s), and {result.removedNotifications} notification(s). Both accounts and payment records were kept.</Alert>}
    {cleanup.isError && <Alert kind="error">{(cleanup.error as Error).message}</Alert>}
    <button className="btn btn-primary" onClick={runCleanup} disabled={cleanup.isPending}>{cleanup.isPending ? 'Removing test activity…' : 'Remove Hannath test activity'}</button>
  </section>;
}

function AdminInner() {
  const q = useQuery<any>({ queryKey: keys.adminData, queryFn: () => apiFetch('/admin/data'), refetchInterval: 60000 });
  const recognitionQueue = useQuery<any[]>({ queryKey: ['admin-recognition'], queryFn: () => apiFetch('/admin/recognition'), refetchInterval: 30000, retry: false });
  const [tab, setTab] = useState('overview');
  const [find, setFind] = useState('');
  if (q.isLoading) return <Loading />;
  if (q.isError || !q.data) return <ErrorBox message="Could not load the admin data." retry={() => q.refetch()} />;
  const d = q.data; const o = d.overview;
  const match = (name: string) => name.toLowerCase().includes(find.trim().toLowerCase());
  const recognitionPending = recognitionQueue.data?.filter(a => a.status === 'pending').length ?? 0;
  const tabs = [['overview', 'Overview'], ['tutors', 'Tutors'], ['certificates', 'Experience Certificates'], ['recognition', `Achievements & Certificates${recognitionPending ? ` (${recognitionPending})` : ''}`], ['recognitionRecords', 'Achievement Records'], ['students', 'Students'], ['messages', 'Messages'], ['chatRecords', 'Chat Records'], ['classes', 'Classes'], ['attendanceRecords', 'Attendance Records'], ['testCleanup', 'Test Data Cleanup'], ['feedback', 'Reported Reviews'], ['payments', 'Payments & bills'], ['paymentMethods', 'Payment Methods'], ['razorpay', 'Razorpay Settings'], ['issues', `Issues${o.openIssues ? ` (${o.openIssues})` : ''}`], ['contact', 'Contact Details'], ['push', 'Phone Notifications'], ['offlineOpportunities', 'Offline Opportunities'], ['policies', 'Policies']];
  const search = <div className="filter-row"><input className="input" placeholder="Search by name…" value={find} onChange={(e) => setFind(e.target.value)} /></div>;
  return (
    <>
      <div className="tabs">{tabs.map(([k, l]) => <button key={k} className={`tab ${k === 'recognition' && recognitionPending ? 'tab-alert' : ''} ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{l}</button>)}</div>
      {recognitionPending > 0 && <div className="card" role="status" style={{ borderColor: 'var(--accent)', padding: 14, marginBottom: 16 }}>
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div><strong>Certificate approvals need your attention</strong><p className="muted small" style={{ margin: '4px 0 0' }}>{recognitionPending} achievement{recognitionPending === 1 ? '' : 's'} are waiting for your review. Check the learner's record before issuing.</p></div>
          <button className="btn btn-primary btn-sm" onClick={() => setTab('recognition')}>Review now</button>
        </div>
      </div>}

      {tab === 'overview' && (
        <>
          <div className="stat-grid">
            <Stat label="Tutors joined" value={o.tutors} tone="accent" /><Stat label="Students joined" value={o.students} tone="accent" /><Stat label="Parents joined" value={o.parents} tone="accent" />
            <Stat label="Open requirements" value={o.openRequirements} /><Stat label="Tutors who got work" value={o.workGiven} /><Stat label="Currently teaching" value={o.currentlyTeaching} />
            <Stat label="Classes confirmed" value={o.classesConfirmed} /><Stat label="Classes completed" value={o.classesCompleted} /><Stat label="Waiting for tutor reply" value={o.pendingClassRequests} />
            <Stat label="Demo classes" value={o.demoClasses} /><Stat label="Open issues" value={o.openIssues} />
            <Stat label="Total received" value={money(o.totalReceived)} tone="good" /><Stat label="Class Avenue 5% earned" value={money(o.platformFeeEarned)} tone="good" /><Stat label="Paid to tutors" value={money(o.tutorSharePaid)} tone="good" />
          </div>
          <h2 style={{ fontSize: 20, marginBottom: 12 }}>Who joined recently</h2>
          <Table head={['Name', 'Type', 'Place', 'Joined']} empty={!d.joined.length}>
            {d.joined.slice(0, 20).map((p: any) => <tr key={p.profileId}><td><strong>{p.name}</strong></td><td>{roleLabel(p.role)}</td><td>{[p.city, p.state].filter(Boolean).join(', ') || '—'}</td><td>{fmtDate(p.joinedAt)}</td></tr>)}
          </Table>
        </>
      )}

      {tab === 'tutors' && (
        <>{search}
          <Table head={['Tutor', 'Joined', 'Applied', 'Got work', 'Classes got', 'Teaching now', 'Classes taken', 'Demos', 'Hours', 'Got payment', 'Paid out', 'Waiting']} empty={!d.tutors.length}>
            {d.tutors.filter((t: any) => match(t.name)).map((t: any) => (
              <tr key={t.tutorId}><td><strong>{t.name}</strong><div className="muted small">{[t.city, t.state].filter(Boolean).join(', ')}</div></td><td>{fmtDate(t.joinedAt)}</td><td>{t.applications}</td><td>{t.gotWork}</td><td>{t.classesGot}</td><td>{yes(t.currentlyTeaching)}</td><td>{t.classesTaken}</td><td>{t.demosGiven}</td><td>{t.hoursTaught}</td><td>{yes(t.gotPayment)}</td><td>{money(t.paidOut)}</td><td>{money(t.pendingPayout)}</td></tr>
            ))}
          </Table></>
      )}

      {tab === 'students' && (
        <>{search}
          <Table head={['Name', 'Type', 'Joined', 'Requirements', 'Got classes', 'Demos taken', 'Classes taken', 'Attended', 'Missed', 'Total paid']} empty={!d.students.length}>
            {d.students.filter((s: any) => match(s.name)).map((s: any) => (
              <tr key={s.profileId}><td><strong>{s.name}</strong><div className="muted small">{[s.city, s.state].filter(Boolean).join(', ')}</div></td><td>{roleLabel(s.role)}</td><td>{fmtDate(s.joinedAt)}</td><td>{s.requirements}</td><td>{s.gotClasses}</td><td>{s.demosTaken}</td><td>{s.classesTaken}</td><td>{s.attended}</td><td>{s.missed}</td><td>{money(s.totalPaid)}</td></tr>
            ))}
          </Table></>
      )}

      {tab === 'classes' && <ClassesTab data={d} />}
      {tab === 'attendanceRecords' && <AttendanceRecordsTab data={d} />}
      {tab === 'testCleanup' && <TestDataCleanupTab />}
      {tab === 'feedback' && <FeedbackReportsTab />}
      {tab === 'messages' && <AdminMessagesTab data={d} />}
      {tab === 'chatRecords' && <ChatRecordsTab />}
      {tab === 'certificates' && <ExperienceCertificatesTab tutors={d.tutors} onUpdated={() => q.refetch()} />}
      {tab === 'recognition' && <RecognitionTab />}
      {tab === 'recognitionRecords' && <RecognitionRecordsTab />}
      {tab === 'payments' && <PaymentsTab data={d} />}
      {tab === 'paymentMethods' && <PaymentMethodsTab />}
      {tab === 'razorpay' && <RazorpaySettingsTab />}
      {tab === 'issues' && (d.issues.length ? <div className="stack">{d.issues.map((i: any) => <IssueCard key={i.id} i={i} />)}</div> : <Empty title="No problems reported" body="Reports from students and tutors appear here." />)}
      {tab === 'contact' && <ContactDetailsTab />}
      {tab === 'push' && <PushSetupTab />}
      {tab === 'offlineOpportunities' && <OfflineOpportunitiesTab />}
      {tab === 'policies' && <PoliciesTab />}\n    </>
  );
}


function PoliciesTab() {
  const q = useQuery<{ content: string; published: boolean }>({
    queryKey: ['admin-policies'], queryFn: () => apiFetch('/admin/policies'), retry: false,
  });
  const [content, setContent] = useState('');
  const [published, setPublished] = useState(false);
  useEffect(() => {
    if (q.data) { setContent(q.data.content ?? ''); setPublished(Boolean(q.data.published)); }
  }, [q.data]);
  const save = useAction(
    (v: { content: string; published: boolean }) => apiFetch('/admin/policies', { method: 'PUT', body: JSON.stringify(v) }),
    [['admin-policies'], ['public-policies']],
  );
  if (q.isLoading) return <Loading count={1} />;
  if (q.isError) return <ErrorBox message="Could not load policies." retry={() => q.refetch()} />;
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate({ content, published }); };
  return <form className="card form-card" onSubmit={submit}>
    <h2 style={{ fontSize: 19 }}>Class Avenue Policies</h2>
    <p className="muted">Write or edit the policies here. They stay hidden from everyone until you publish them. Published policies appear at the bottom of every page.</p>
    <div className="field"><label>Policy content</label><textarea className="input" rows={12} maxLength={30000} value={content} onChange={e => setContent(e.target.value)} placeholder="Write Class Avenue's policies here..." /></div>
    <label className="row" style={{ gap: 10, alignItems: 'center' }}>
      <input type="checkbox" checked={published} onChange={e => setPublished(e.target.checked)} />
      <strong>Make policies visible to everyone</strong>
    </label>
    <div className="row">
      <button className="btn btn-primary" type="submit" disabled={save.isPending}>Save policies</button>
      <span className="muted small">{published ? 'Will be visible after saving.' : 'Will remain hidden after saving.'}</span>
    </div>
    {save.isSuccess && <Alert kind="ok">Policies saved.</Alert>}
    {save.isError && <Alert kind="error">Could not save policies. Please try again.</Alert>}
  </form>;
}


/** Only the app owner (ADMIN_EMAILS) can open this page. Everyone else sees "not found". */
export default function AdminPage() {
  const { isSignedIn, isLoaded } = useAuth();
  const me = useQuery<{ isAdmin: boolean }>({ queryKey: keys.adminMe, queryFn: () => apiFetch('/admin/me'), enabled: Boolean(isSignedIn), retry: false });
  if (!isLoaded || (isSignedIn && me.isLoading)) return <Shell><div className="page-wrap page"><Loading count={1} /></div></Shell>;
  if (!isSignedIn || !me.data?.isAdmin) return <NotFound />;
  return (
    <Shell>
      <div className="page-wrap page">
        <PageHead title={<><ShieldCheck size={26} style={{ display: 'inline', verticalAlign: '-3px', color: 'var(--accent)' }} /> Owner dashboard</>} sub="Everything happening on Class Avenue: who joined, who got work and classes, payments and problems." />
        <AdminInner />
      </div>
    </Shell>
  );
}
