import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BriefcaseBusiness, Check, FilePlus2, GraduationCap, HeartHandshake, LifeBuoy, MessageCircle, Search, Send } from 'lucide-react';
import {
  getGetAccountDashboardQueryKey, getGetAccountProfileQueryKey, useGetAccountDashboard, useGetAccountProfile,
  useListMyApplications, useSaveAccountProfile,
} from '@workspace/api-client-react';
import { Alert, AuthGate, Avatar, CertBanner, Empty, ErrorBox, ListEditor, Loading, PageHead, Pill, Shell } from '@/components/kit';
import { ApplicationRow } from '@/pages/requirements';
import {
  apiFetch, keys, useAction, useClasses, useIssues, useMessages, useNotifications, useSummary, type ChatMessage,
} from '@/lib/api';
import { fmtDate, roleLabel } from '@/lib/site';

const errStatus = (e: unknown) => (typeof e === 'object' && e !== null && 'status' in e ? (e as any).status : undefined);
const clean = (a: string[]) => a.map((s) => s.trim()).filter(Boolean);
const csv = (v: string) => v.split(',').map((s) => s.trim()).filter(Boolean);
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/* ================= My details (create / edit) ================= */
function DetailsForm({ existing, onSaved }: { existing?: any; onSaved?: () => void }) {
  const qc = useQueryClient();
  const save = useSaveAccountProfile();
  const queryRole = new URLSearchParams(window.location.search).get('role');
  const startRole = existing?.role ?? (['student', 'tutor', 'parent'].includes(queryRole ?? '') ? queryRole : 'student');
  const tp = existing?.tutorProfile;
  const [f, setF] = useState({
    displayName: existing?.displayName ?? '', role: startRole as string, gender: existing?.gender ?? 'prefer-not-to-say',
    state: existing?.state ?? '', city: existing?.city ?? '', languages: (existing?.languages ?? []).join(', '),
    isMinor: existing?.isMinor ?? false, parentConsentGiven: existing?.parentConsentGiven ?? false,
    subjects: (tp?.subjects ?? []).join(', '), hourlyFee: tp?.hourlyFee ? String(tp.hourlyFee) : '',
    online: tp ? tp.teachingModes.includes('online') : true, offline: tp ? tp.teachingModes.includes('offline') : false,
  });
  const [quals, setQuals] = useState<string[]>(tp?.qualifications?.length ? tp.qualifications : ['']);
  const [exps, setExps] = useState<string[]>(tp?.experienceNotes?.length ? tp.experienceNotes : ['']);
  const [others, setOthers] = useState<string[]>(tp?.skills?.length ? tp.skills : ['']);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const isTutor = f.role === 'tutor';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(''); setSaved(false);
    const q = clean(quals);
    const modes = [...(f.online ? ['online'] : []), ...(f.offline ? ['offline'] : [])] as ('online' | 'offline')[];
    if (isTutor) {
      if (!q.length) { setError('Please add at least one qualification.'); return; }
      if (!csv(f.subjects).length) { setError('Please add the subjects you teach.'); return; }
      if (!modes.length) { setError('Choose online, in person, or both.'); return; }
      if (!(Number(f.hourlyFee) > 0)) { setError('Please enter your fee per hour.'); return; }
    }
    const tutorProfile = isTutor ? {
      photoUrl: tp?.photoUrl ?? null, education: q.join(', ').slice(0, 200), qualifications: q, subjects: csv(f.subjects),
      skills: clean(others), experienceNotes: clean(exps), experienceYears: tp?.experienceYears ?? 0, levels: tp?.levels ?? [],
      teachingModes: modes, availability: tp?.availability ?? [], hourlyFee: Number(f.hourlyFee), demoAvailable: true,
    } : undefined;
    save.mutate({
      data: {
        displayName: f.displayName.trim(), role: f.role as 'student' | 'tutor' | 'parent', gender: f.gender as any, state: f.state, city: f.city,
        languages: csv(f.languages), isMinor: !isTutor && f.isMinor, parentConsentGiven: !isTutor && f.isMinor ? f.parentConsentGiven : false, tutorProfile,
      },
    }, {
      onSuccess: () => {
        setSaved(true);
        qc.invalidateQueries({ queryKey: getGetAccountProfileQueryKey() });
        qc.invalidateQueries({ queryKey: getGetAccountDashboardQueryKey() });
        qc.invalidateQueries({ queryKey: keys.summary });
        onSaved?.();
      },
      onError: (err: any) => setError(err?.data?.error || err?.message || 'Could not save. Please check your details.'),
    });
  };

  return (
    <form className="card form-card" onSubmit={submit}>
      {!existing && (
        <div className="form-section">
          <h2><span>1</span>I am joining as</h2>
          <div className="grid-3">
            {([['student', 'Student', GraduationCap], ['parent', 'Parent / Guardian', HeartHandshake], ['tutor', 'Tutor', BriefcaseBusiness]] as const).map(([val, label, Icon]) => (
              <button type="button" key={val} className={`card card-link role-card ${f.role === val ? 'is-selected' : ''}`} style={f.role === val ? { borderColor: 'var(--primary)', background: 'var(--primary-soft)' } : undefined} onClick={() => setF({ ...f, role: val })}>
                <span className="role-icon"><Icon size={22} /></span><strong>{label}</strong>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="form-section">
        <h2><span>{existing ? 1 : 2}</span>About you</h2>
        <div className="field"><label>Your name</label><input required maxLength={100} value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} data-testid="input-profile-display-name" /></div>
        <div className="field-row">
          <div className="field"><label>City</label><input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></div>
          <div className="field"><label>State</label><input value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} /></div>
        </div>
        <div className="field-row">
          <div className="field"><label>Languages you speak</label><input value={f.languages} onChange={(e) => setF({ ...f, languages: e.target.value })} placeholder="Hindi, English" /></div>
          <div className="field"><label>Gender <span className="optional-tag">optional</span></label>
            <select value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value })}>
              <option value="prefer-not-to-say">Prefer not to say</option><option value="female">Female</option><option value="male">Male</option><option value="non-binary">Non-binary</option>
            </select></div>
        </div>
        {!isTutor && (
          <>
            <label className="check"><input type="checkbox" checked={f.isMinor} onChange={(e) => setF({ ...f, isMinor: e.target.checked })} />The learner is under 18</label>
            {f.isMinor && <label className="check"><input type="checkbox" checked={f.parentConsentGiven} onChange={(e) => setF({ ...f, parentConsentGiven: e.target.checked })} />A parent or guardian agrees to this account</label>}
          </>
        )}
      </div>

      {isTutor && (
        <>
          <div className="form-section">
            <h2><span>{existing ? 2 : 3}</span>Your teaching details</h2>
            <div className="field"><label>Qualifications</label><ListEditor values={quals} onChange={setQuals} placeholder="e.g. B.Sc. Mathematics, B.Ed." addLabel="Add qualification" /></div>
            <div className="field"><label>Experience <span className="optional-tag">optional</span></label><ListEditor values={exps} onChange={setExps} placeholder="e.g. 3 years teaching Class 9–10 Maths" addLabel="Add experience" /></div>
            <div className="field"><label>Others <span className="optional-tag">optional</span></label><ListEditor values={others} onChange={setOthers} placeholder="e.g. Awards, skills, anything else" addLabel="Add more" /></div>
          </div>
          <div className="form-section">
            <h2><span>{existing ? 3 : 4}</span>What you teach</h2>
            <div className="field"><label>Subjects</label><input value={f.subjects} onChange={(e) => setF({ ...f, subjects: e.target.value })} placeholder="Maths, Physics" /><small>Separate with commas.</small></div>
            <div className="field-row">
              <div className="field"><label>Your fee per hour (₹)</label><input type="number" min="0" value={f.hourlyFee} onChange={(e) => setF({ ...f, hourlyFee: e.target.value })} /></div>
              <div className="field"><label>You teach</label>
                <label className="check"><input type="checkbox" checked={f.online} onChange={(e) => setF({ ...f, online: e.target.checked })} />Online</label>
                <label className="check"><input type="checkbox" checked={f.offline} onChange={(e) => setF({ ...f, offline: e.target.checked })} />In person</label></div>
            </div>
          </div>
        </>
      )}

      {error && <Alert kind="error">{error}</Alert>}
      {saved && <Alert kind="ok"><Check size={16} />Saved.</Alert>}
      <button className="btn btn-primary" disabled={save.isPending} data-testid="button-save-profile">{save.isPending ? 'Saving…' : existing ? 'Save changes' : 'Create my profile'}</button>
    </form>
  );
}

/* ================= Class requests ================= */
function ClassesTab({ role, attendanceOnly = false }: { role: string; attendanceOnly?: boolean }) {
  const q = useClasses();
  const [stickerChoice, setStickerChoice] = useState<Record<string, string>>({});
  const [attendance, setAttendance] = useState<Record<string, { date: string; start: string; end: string }>>({});
  const awardSticker = useAction((v: any) => apiFetch('/stickers/award', { method: 'POST', body: JSON.stringify(v) }), [['my-stickers']]);
  const act = useAction(({ id, body }: any) => apiFetch(`/classes/${id}`, { method: 'PATCH', body: JSON.stringify(body) }), [keys.classes, keys.summary, keys.notifications]);
  const isTutor = role === 'tutor';
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox retry={() => q.refetch()} />;
  const classRows = attendanceOnly ? (q.data ?? []).filter(c => c.status === 'confirmed' || (c.status === 'completed' && c.attended === true)) : (q.data ?? []);
  if (!classRows.length) return <Empty title={attendanceOnly ? 'No attendance records yet' : 'No class requests yet'} body={attendanceOnly ? 'Attendance records will appear here when a class is accepted or completed.' : isTutor ? 'When a student requests a class, it will appear here and you will get a notification.' : 'Find a tutor and send a class request. It will show up here.'} cta={!attendanceOnly && !isTutor ? 'Find a tutor' : undefined} href={!attendanceOnly && !isTutor ? '/tutors' : undefined} />;
  const go = (id: string, body: any) => act.mutate({ id, body });
  const attendanceFor = (id: string) => attendance[id] ?? { date: new Date().toISOString().slice(0, 10), start: '', end: '' };
  const minutesFor = (id: string) => { const v = attendanceFor(id); if (!v.start || !v.end) return 0; const [sh, sm] = v.start.split(':').map(Number); const [eh, em] = v.end.split(':').map(Number); return eh * 60 + em - sh * 60 - sm; };
  return (
    <div className="stack">
      {act.isError && <Alert kind="error">{(act.error as Error).message}</Alert>}
      {classRows.map((c) => (
        <div className="card item" key={c.id}>
          <Avatar name={isTutor ? c.studentName : c.tutorName} />
          <div className="item-body">
            <div className="row-between"><h3>{isTutor ? c.studentName : c.tutorName}</h3><div className="row" style={{ gap: 6 }}>{c.isDemo && <span className="pill pill-blue">Free demo</span>}<Pill status={c.status} /></div></div>
            <p><strong>{c.subject}</strong>{c.preferredTime ? ` · ${c.preferredTime}` : ''} · {c.durationMinutes} min</p>
            {c.note && <p className="muted">“{c.note}”</p>}
            <span className="muted small">Requested {when(c.createdAt)}{c.status === 'completed' ? ` · ${c.attended === false ? 'Not conducted / not attended' : 'Attended'}` : ''}</span>
            {c.status === 'completed' && c.attended === true && <div className="card" style={{ padding: 10, marginTop: 10 }}><strong>Class attendance</strong><p className="muted small">{c.attendanceDate || 'Date not recorded'} · {c.attendanceStartTime || '--:--'}–{c.attendanceEndTime || '--:--'} · {c.durationMinutes} minutes</p>{c.attendanceConfirmed ? <Pill status="confirmed" /> : <span className="pill pill-blue">Waiting for confirmation</span>}</div>}
            <div className="item-actions">
              {isTutor && c.status === 'requested' && <><button className="btn btn-green btn-sm" disabled={act.isPending} onClick={() => go(c.id, { action: 'confirm' })}>Accept</button><button className="btn btn-danger btn-sm" disabled={act.isPending} onClick={() => go(c.id, { action: 'decline' })}>Decline</button></>}
              {isTutor && c.status === 'confirmed' && <div className="card form-card" style={{ padding: 12, marginTop: 10 }}>
                <strong>Attendance sheet</strong><p className="muted small">Reminder: mark attendance after every class.</p>
                <div className="field"><label>Class date</label><input type="date" value={attendanceFor(c.id).date} onChange={e => setAttendance(v => ({ ...v, [c.id]: { ...attendanceFor(c.id), date: e.target.value } }))} /></div>
                <div className="row" style={{ gap: 8 }}><div className="field grow"><label>Start time</label><input type="time" value={attendanceFor(c.id).start} onChange={e => setAttendance(v => ({ ...v, [c.id]: { ...attendanceFor(c.id), start: e.target.value } }))} /></div><div className="field grow"><label>End time</label><input type="time" value={attendanceFor(c.id).end} onChange={e => setAttendance(v => ({ ...v, [c.id]: { ...attendanceFor(c.id), end: e.target.value } }))} /></div></div>
                {minutesFor(c.id) > 0 && <p className="muted small">Total class time: {Math.floor(minutesFor(c.id)/60)} hr {minutesFor(c.id)%60} min</p>}
                <button className="btn btn-green btn-sm" disabled={act.isPending || !attendanceFor(c.id).date || !attendanceFor(c.id).start || !attendanceFor(c.id).end || minutesFor(c.id) <= 0} onClick={() => go(c.id, { action: 'complete', attended: true, attendanceDate: attendanceFor(c.id).date, attendanceStartTime: attendanceFor(c.id).start, attendanceEndTime: attendanceFor(c.id).end })}>Submit attendance</button>
                <button className="btn btn-ghost btn-sm" disabled={act.isPending} onClick={() => go(c.id, { action: 'complete', attended: false })}>Class not conducted / student absent</button>
              </div>}
              {!isTutor && ['requested', 'confirmed'].includes(c.status) && <button className="btn btn-danger btn-sm" disabled={act.isPending} onClick={() => go(c.id, { action: 'cancel' })}>Cancel request</button>}
              {!isTutor && c.status === 'completed' && c.attended === true && !c.attendanceConfirmed && <button className="btn btn-green btn-sm" disabled={act.isPending} onClick={() => go(c.id, { action: 'attendance-confirm' })}>Confirm attendance</button>}
              {!isTutor && c.status === 'completed' && c.attended === true && c.attendanceConfirmed && <p className="muted small">Thank you. Attendance confirmed.</p>}
              {isTutor && c.status === 'completed' && c.attended !== false && <div className="card" style={{ padding: 10, marginTop: 10 }}>
                <label className="muted small">Award a sticker to this student</label>
                <select className="input" value={stickerChoice[c.id] ?? ''} onChange={e => setStickerChoice(v => ({ ...v, [c.id]: e.target.value }))}>
                  <option value="">Choose a sticker</option>
                  {['Bronze','Silver','Gold','Diamond','Platinum','Master','Legend','Grandmaster','Mythic','Infinity'].flatMap(collection => Array.from({ length: 15 }, (_, i) => <option key={collection + i} value={collection + ':' + collection.toLowerCase() + '-' + String(i + 1).padStart(2,'0')}>{collection} · Sticker {i + 1}</option>))}
                </select>
                <button className="btn btn-soft btn-sm" style={{ marginTop: 8 }} disabled={!stickerChoice[c.id] || awardSticker.isPending} onClick={() => {
                  const [collection, stickerCode] = stickerChoice[c.id].split(':');
                  awardSticker.mutate({ classSessionId: c.id, collection, stickerCode }, { onSuccess: () => setStickerChoice(v => ({ ...v, [c.id]: '' })) });
                }}>Give sticker</button>
              </div>}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ================= Messages ================= */
function MessageBody({ body, fromMe }: { body: string; fromMe: boolean }) {
  const parts = body.split(/((?:https?:\/\/|www\.)[^\s]+|meet\.google\.com\/[^\s]+)/gi);
  return <>{parts.map((part, index) => {
    const candidate = part.replace(/[.,!?;:)}\]]+$/, '');
    const trailing = part.slice(candidate.length);
    const isLink = /^(https?:\/\/|www\.|meet\.google\.com\/)/i.test(candidate);
    if (!isLink) return part;
    const href = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
    return <span key={index} style={{ display: 'inline' }}><a href={href} target="_blank" rel="noopener noreferrer" style={{ color: fromMe ? '#ffffff' : 'var(--primary)', textDecoration: 'underline', overflowWrap: 'anywhere', cursor: 'pointer', fontWeight: 600 }}>{candidate}</a>{trailing}</span>;
  })}</>;
}
function MessagesTab() {
  const q = useMessages();
  const search = useSearch();
  const [sel, setSel] = useState(new URLSearchParams(search).get('with') ?? '');
  const [text, setText] = useState('');
  const read = useAction((partnerProfileId: string) => apiFetch('/messages/read', { method: 'POST', body: JSON.stringify({ partnerProfileId }) }), [keys.messages, keys.summary]);
  const send = useAction((v: any) => apiFetch('/messages', { method: 'POST', body: JSON.stringify(v) }), [keys.messages, keys.summary]);
  const convos = useMemo(() => {
    const map = new Map<string, { id: string; name: string; items: ChatMessage[]; unread: number }>();
    [...(q.data ?? [])].reverse().forEach((m) => {
      const c = map.get(m.partnerProfileId) ?? { id: m.partnerProfileId, name: m.partnerName, items: [], unread: 0 };
      c.items.push(m); if (!m.read) c.unread += 1; map.set(m.partnerProfileId, c);
    });
    return [...map.values()].sort((a, b) => b.items[b.items.length - 1].createdAt.localeCompare(a.items[a.items.length - 1].createdAt));
  }, [q.data]);
  const current = convos.find((c) => c.id === sel) ?? convos[0];
  useEffect(() => { if (current && current.unread > 0 && !read.isPending) read.mutate(current.id); /* eslint-disable-next-line */ }, [current?.id, current?.unread]);
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox retry={() => q.refetch()} />;
  if (!convos.length) return <Empty title="No messages yet" body="Open a tutor's profile and tap “Send a message”. Replies will appear here and you will get a notification." cta="Find a tutor" href="/tutors" />;
  return (
    <div className="chat-layout">
      <div className="card convo-list">
        {convos.map((c) => (
          <button key={c.id} className={`convo ${current?.id === c.id ? 'active' : ''}`} onClick={() => setSel(c.id)}>
            <Avatar name={c.name} /><span className="grow"><strong>{c.name}</strong><small>{c.items[c.items.length - 1].body}</small></span>{c.unread > 0 && <span className="badge-dot">{c.unread}</span>}
          </button>
        ))}
      </div>
      {current && (
        <div className="card chat-pane">
          <strong>{current.name}</strong>
          <div className="bubbles" aria-live="polite">{current.items.map((m) => <div key={m.id} className={`bubble ${m.fromMe ? 'me' : ''}`}><MessageBody body={m.body} fromMe={m.fromMe} /><small>{when(m.createdAt)}</small></div>)}</div>
          <form className="row" style={{ flexWrap: 'nowrap' }} onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; send.mutate({ toProfileId: current.id, body: text }, { onSuccess: () => setText('') }); }}>
            <input className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a message or paste a Google Meet link…" maxLength={2000} />
            <button className="btn btn-primary" disabled={send.isPending || !text.trim()}><Send size={16} />Send</button>
          </form>
          {send.isError && <Alert kind="error">{(send.error as Error).message}</Alert>}
        </div>
      )}
    </div>
  );
}

/* ================= Notifications ================= */
function NoticesTab() {
  const q = useNotifications();
  const mark = useAction(() => apiFetch('/notifications/read', { method: 'POST' }), [keys.notifications, keys.summary]);
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox retry={() => q.refetch()} />;
  const unread = q.data?.filter((n) => !n.read).length ?? 0;
  return (
    <div className="stack">
      <div className="row-between">
        <p className="muted">You are notified here whenever you get a new message or class request.</p>
        {unread > 0 && <button className="btn btn-soft btn-sm" onClick={() => mark.mutate(undefined)}>Mark all as read</button>}
      </div>
      {q.data?.length ? q.data.map((n) => (
        <button type="button" key={n.id} className={`card item ${n.read ? '' : 'unread'}`} style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }} onClick={() => { if (!n.read) mark.mutate(undefined); window.location.href = n.targetUrl || '/profile?tab=notices'; }}>
          <span className="notice-icon"><Bell size={18} /></span>
          <div className="item-body"><strong>{n.title}</strong>{n.body && <span className="muted">{n.body}</span>}<span className="muted small">{when(n.createdAt)} · Tap to open</span></div>
        </button>
      )) : <Empty title="Nothing new" body="Your notifications will show up here." />}
    </div>
  );
}


function AchievementsTab({ role }: { role: string }) {
  const q = useQuery<any[]>({ queryKey: ['my-recognition'], queryFn: () => apiFetch('/recognition'), retry: false });
  const progress = useQuery<any>({ queryKey: ['my-recognition-progress'], queryFn: () => apiFetch('/recognition/progress'), retry: false });
  if (q.isLoading || progress.isLoading) return <Loading />;
  if (q.isError || progress.isError) return <ErrorBox message="Could not load achievements." retry={() => { q.refetch(); progress.refetch(); }} />;
  const awards = (q.data ?? []).filter(a => role === 'tutor' ? a.category === 'tutor' : a.category === 'student');
  const issued = awards.filter(a => a.status === 'issued');
  const count = progress.data?.completedClasses ?? 0;
  if (role === 'tutor') {
    const hours = Number(progress.data?.teachingHours ?? 0);
    const activeMonths = Number(progress.data?.activeMonths ?? 0);
    const tutorLevels = [
      { key: 'hours-50', label: '50 teaching hours', value: 50, current: hours, unit: 'hours' },
      { key: 'hours-100', label: '100 teaching hours', value: 100, current: hours, unit: 'hours' },
      ...Array.from({ length: Math.max(40, Math.ceil(activeMonths / 6) + 1) }, (_, i) => {
        const months = (i + 1) * 6;
        return { key: `service-${months}`, label: months % 12 === 0 ? `${months / 12} year${months === 12 ? '' : 's'} active teaching` : `${months} months active teaching`, value: months, current: activeMonths, unit: 'months' };
      }),
    ];
    const next = tutorLevels.find(level => level.current < level.value);
    const progressPct = next ? Math.min(100, Math.round(next.current / next.value * 100)) : 100;
    return <div className="stack">
      <div className="card form-card">
        <h2>My tutor achievement journey</h2>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><span className={progress.data?.isActive ? 'pill pill-green' : 'pill'}>{progress.data?.isActive ? '● Active Tutor' : '○ Currently inactive'}</span><span className="muted small">Earned rewards remain permanent.</span></div>
        <p className="muted">Your verified classes, teaching hours and active-teaching milestones appear here.</p>
        <div className="stat-grid">
          <div className="card stat"><span>Verified classes completed</span><strong>{count}</strong></div>
          <div className="card stat"><span>Verified teaching hours</span><strong>{hours.toFixed(1)}</strong></div>
          <div className="card stat"><span>Active teaching months</span><strong>{activeMonths}</strong></div>
          <div className="card stat"><span>Achievements earned</span><strong>{awards.length}</strong></div>
        </div>
        <div className="card" style={{ padding: 16, marginBottom: 16 }}>
          <div className="row-between"><strong>{next ? `${Math.max(0, next.value - next.current)} ${next.unit} to next milestone` : 'All current milestones completed'}</strong><span className="muted small">{progressPct}%</span></div>
          <div style={{ height: 9, borderRadius: 20, background: 'var(--border)', overflow: 'hidden', marginTop: 10 }}><div style={{ width: `${progressPct}%`, height: '100%', borderRadius: 20, background: 'var(--accent)' }} /></div>
          {next && <p className="muted small" style={{ marginBottom: 0 }}>Next: {next.label}</p>}
        </div>
        <h3>Tutor milestone path</h3>
        <div className="stack" style={{ gap: 10 }}>
          {tutorLevels.map((level, index) => {
            const done = level.current >= level.value;
            const previousDone = index === 0 || tutorLevels[index - 1].current >= tutorLevels[index - 1].value;
            const unlocked = done || previousDone;
            const type = level.unit === 'hours' ? (level.value === 100 ? 'Badge + Appreciation + Experience Certificate' : 'Badge + Appreciation Certificate') : 'Badge + Appreciation + Experience Certificate';
            const beyondFiveYears = level.unit === 'months' && level.value > 60;
            return <div className="card item" key={level.key} style={{ borderColor: done ? 'var(--accent)' : 'var(--border)', opacity: unlocked ? 1 : 0.58 }}>
              <span className="notice-icon" style={{ background: done ? 'var(--accent-soft)' : 'var(--surface)' }}>{done ? '🏅' : unlocked ? '⭐' : '🔒'}</span>
              <div className="item-body"><div className="row-between"><strong>{level.label}</strong><Pill status={done ? 'approved' : unlocked ? 'pending' : 'locked'} /></div>
                <span className="muted small">{level.current} / {level.value} {level.unit} · {done ? 'Completed' : unlocked ? 'Next milestone' : 'Locked until the previous milestone is completed'}</span>
                <span className="muted small">{type}{beyondFiveYears ? ' · Future milestone beyond 5 years' : ''}</span>
              </div>
            </div>;
          })}
        </div>
        <h3 style={{ marginTop: 22 }}>My earned tutor rewards</h3>
        <div className="stack">{awards.length ? awards.map(a => <div className="card item" key={a.id}>
          <span className="notice-icon"><GraduationCap size={20}/></span><div className="item-body">
            <div className="row-between"><strong>{a.title}</strong><Pill status={a.status === 'issued' ? 'approved' : 'pending'} /></div>
            <span className="muted small">Tutor milestone · Earned {fmtDate(a.earnedAt)}</span>
            <span className="muted small">{a.certificateType === 'badge+appreciation+experience' ? 'Badge + Appreciation + Experience Certificate' : 'Badge + Appreciation Certificate'}</span>
            {a.issuedAt && <span className="muted small">Approved {fmtDate(a.issuedAt)}</span>}
          </div></div>) : <Empty title="Your tutor journey starts here" body="Complete verified teaching hours to unlock tutor achievements." />}</div>
      </div>
    </div>;
  }
  const levels = [
    { n: 1, title: 'First Step' }, { n: 5, title: 'Learning Explorer' }, { n: 10, title: 'Rising Star' },
    { n: 25, title: 'Knowledge Seeker' }, { n: 50, title: 'Super Learner' }, { n: 100, title: 'Class Avenue Champion' },
    { n: 150, title: 'Learning Hero' }, { n: 200, title: 'Master Learner' }, { n: 250, title: 'Brilliant Achiever' },
    { n: 300, title: 'Learning Legend' },
  ];
  for (let n = 350; n <= Math.max(1000, count + 300); n += 50) levels.push({ n, title: ({350:'Curious Creator',400:'Bright Mind',450:'Skill Builder',500:'Knowledge Champion',550:'Super Thinker',600:'Genius Explorer',650:'Learning Star',700:'Brilliant Mind',750:'Wisdom Seeker',800:'Grand Scholar',850:'Master Explorer',900:'Legendary Learner',950:'Infinity Thinker',1000:'Class Avenue Super Legend'} as Record<number,string>)[n] ?? `Learning Level ${n}` });
  const next = levels.find(level => level.n > count);
  const previous = [...levels].reverse().find(level => level.n <= count);
  const percent = next ? Math.min(100, Math.round((count - (previous?.n ?? 0)) / (next.n - (previous?.n ?? 0)) * 100)) : 100;
  const mascots = ['🚀','🦊','🌟','🧩','🐼','🏰'];
  return <div className="stack">
    <div className="card form-card" style={{ overflow:'hidden', background:'linear-gradient(135deg,#dbeafe,#fce7f3 52%,#fef3c7)', border:'2px solid #bfdbfe' }}>
      <div className="row-between" style={{alignItems:'flex-start'}}>
        <div style={{maxWidth:'74%'}}>
          <span style={{display:'inline-block',padding:'5px 10px',borderRadius:20,background:'#ffffffbb',color:'#1d4ed8',fontSize:11,fontWeight:900}}>CLASS AVENUE GAME WORLD</span>
          <h2 style={{fontSize:26,lineHeight:1.12,margin:'12px 0 6px',color:'#172554'}}>Learning Adventure!</h2>
          <p style={{color:'#334155',margin:0}}>Every class is a new step. Keep learning and unlock your next reward!</p>
        </div>
        <div style={{fontSize:58,filter:'drop-shadow(0 5px 2px #0002)'}}>🦉</div>
      </div>
      <div className="row" style={{gap:8,flexWrap:'wrap',marginTop:16}}>
        <span style={{borderRadius:20,padding:'6px 10px',background:progress.data?.isActive?'#dcfce7':'#ffffffbb',color:progress.data?.isActive?'#166534':'#475569',fontSize:12,fontWeight:800}}>{progress.data?.isActive?'🟢 Active Student':'⚪ Currently inactive'}</span>
        <span style={{borderRadius:20,padding:'6px 10px',background:'#ffffffbb',color:'#475569',fontSize:12,fontWeight:800}}>🏅 {awards.length} rewards earned</span>
      </div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:10,marginTop:16}}>
        <div style={{borderRadius:16,padding:13,background:'#ffffffd9',boxShadow:'0 3px 0 #bfdbfe'}}><div style={{fontSize:12,color:'#475569'}}>📚 Classes completed</div><strong style={{display:'block',fontSize:30,color:'#1d4ed8'}}>{count}</strong></div>
        <div style={{borderRadius:16,padding:13,background:'#ffffffd9',boxShadow:'0 3px 0 #fbcfe8'}}><div style={{fontSize:12,color:'#475569'}}>🎁 Rewards earned</div><strong style={{display:'block',fontSize:30,color:'#be185d'}}>{awards.length}</strong></div>
      </div>
    </div>
    <div className="card form-card" style={{border:'2px solid #c4b5fd',background:'linear-gradient(135deg,#f5f3ff,#eff6ff)'}}>
      <div className="row-between" style={{gap:8}}><strong style={{color:'#4c1d95'}}>{next?`Only ${next.n-count} more class${next.n-count===1?'':'es'} to your next reward!`:'You reached every displayed level!'}</strong><span style={{color:'#6d28d9',fontWeight:900}}>{percent}%</span></div>
      <div style={{height:15,borderRadius:20,background:'#ddd6fe',overflow:'hidden',marginTop:12,border:'2px solid #c4b5fd'}}><div style={{width:`${percent}%`,height:'100%',borderRadius:20,background:'linear-gradient(90deg,#8b5cf6,#ec4899)',transition:'width .4s'}}/></div>
      <p style={{color:'#5b21b6',fontSize:13,margin:'9px 0 0'}}>{next?`Next adventure stop: ${next.title} · ${next.n} classes`:'Amazing work, Learning Legend!'}</p>
    </div>
    <div className="card form-card">
      <div className="row-between"><h2 style={{margin:0}}>🗺️ Your reward trail</h2><span className="pill pill-blue">{levels.length} levels</span></div>
      <p className="muted small">Follow the trail from your first step to legendary levels. Every 100 classes brings a special Appreciation Certificate.</p>
      <div className="stack" style={{gap:10}}>
        {levels.map((level,index)=>{
          const done=count>=level.n, prev=levels[index-1], current=!done&&(!prev||count>=prev.n), special=level.n%100===0;
          const part=current?Math.max(0,Math.min(100,Math.round(((count-(prev?.n??0))/(level.n-(prev?.n??0)))*100))):done?100:0;
          return <div key={level.n} style={{position:'relative',marginLeft:index%2?22:0,marginRight:index%2?0:22}}>
            {index>0&&<div style={{position:'absolute',left:index%2?'auto':22,right:index%2?22:'auto',top:-12,height:14,borderLeft:'3px dashed #c4b5fd'}}/>}
            <div style={{borderRadius:19,padding:13,border:current?'3px solid #8b5cf6':done?'2px solid #86efac':'1px solid #cbd5e1',background:done?'linear-gradient(135deg,#dcfce7,#f0fdf4)':current?'linear-gradient(135deg,#f5f3ff,#fff)':'linear-gradient(135deg,#f1f5f9,#e2e8f0)',boxShadow:current?'0 5px 0 #c4b5fd,0 8px 15px #00000012':done?'0 3px 0 #bbf7d0':'0 3px 0 #cbd5e1',opacity:(!done && !current) ? 0.78 : 1}}>
              <div className="row" style={{alignItems:'center',gap:11}}>
                <div style={{width:55,height:55,flexShrink:0,borderRadius:17,display:'grid',placeItems:'center',fontSize:31,background:done?'#bbf7d0':current?['#dbeafe','#ffedd5','#fef3c7','#ede9fe','#dcfce7','#fce7f3'][index%6]:'#cbd5e1',boxShadow:'inset 0 -4px 0 #00000010'}}>{done?'🏆':current?mascots[index%mascots.length]:'🎁'}</div>
                <div className="item-body">
                  <div className="row-between" style={{gap:6,alignItems:'center'}}><strong style={{color:done?'#166534':current?'#5b21b6':'#475569'}}>{level.title}</strong><span style={{borderRadius:20,padding:'4px 8px',fontSize:10,fontWeight:900,whiteSpace:'nowrap',background:done?'#bbf7d0':current?'#ede9fe':'#e2e8f0',color:done?'#166534':current?'#6d28d9':'#64748b'}}>{done?'✓ UNLOCKED':current?'⭐ NEXT STOP':'🔒 LOCKED'}</span></div>
                  <div className="muted small">{level.n} completed classes</div>
                  <div style={{color:special?'#92400e':'#475569',fontSize:11,fontWeight:special?800:600,marginTop:3}}>{special?'🏅 Badge + Appreciation Certificate':'🌟 Achievement badge'}</div>
                </div>
              </div>
              {current&&<div style={{marginTop:11}}><div style={{height:9,borderRadius:20,background:'#e9d5ff',overflow:'hidden'}}><div style={{width:`${part}%`,height:'100%',background:'linear-gradient(90deg,#8b5cf6,#ec4899)',borderRadius:20}}/></div><div style={{color:'#6d28d9',fontSize:11,fontWeight:800,marginTop:5}}>{count} / {level.n} classes completed</div></div>}
            </div>
          </div>;
        })}
      </div>
    </div>
    <div className="card form-card">
      <h2>🎖️ My earned rewards</h2><p className="muted small">Your approved certificates and badges stay with you permanently, even if you become inactive.</p>
      <div className="stack">{awards.length?awards.map(a=><div className="card item" key={a.id}><span className="notice-icon"><GraduationCap size={20}/></span><div className="item-body"><div className="row-between"><strong>{a.title}</strong><Pill status={a.status==='issued'?'approved':'pending'}/></div><span className="muted small">Student milestone · Earned {fmtDate(a.earnedAt)}</span><span className="muted small">{a.certificateType==='badge'?'Achievement badge':'Badge + Appreciation Certificate'}</span>{a.issuedAt&&<span className="muted small">Approved {fmtDate(a.issuedAt)}</span>}</div></div>):<Empty title="Your adventure starts here!" body="Complete verified classes to unlock your first badge. Your first step is waiting!"/>}</div>
    </div>
  </div>;
}



function FeedbackTab({ role }: { role: string }) {
  const qc = useQueryClient();
  const eligible = useQuery<any[]>({ queryKey: ['feedback-eligible'], queryFn: () => apiFetch('/feedback/eligible'), retry: false });
  const categories = role === 'tutor'
    ? ['Participation', 'Interest in Learning', 'Punctuality', 'Communication', 'Cooperation']
    : ['Subject Knowledge', 'Concept Clarity', 'Communication', 'Punctuality', 'Preparation'];
  const [selected, setSelected] = useState('');
  const [scores, setScores] = useState<Record<string, number>>({});
  const [review, setReview] = useState('');
  const send = useAction((v: any) => apiFetch('/feedback', { method: 'POST', body: JSON.stringify(v) }), [['feedback-eligible']]);
  if (eligible.isLoading) return <Loading />;
  if (eligible.isError) return <ErrorBox message="Could not load feedback requests." retry={() => eligible.refetch()} />;
  const submit = () => {
    if (!selected || categories.some(c => !scores[c])) return;
    send.mutate({ classSessionId: selected, scores, review }, { onSuccess: () => { setSelected(''); setScores({}); setReview(''); qc.invalidateQueries({ queryKey: ['feedback-eligible'] }); } });
  };
  return <div className="stack"><div className="card form-card">
    <h2>Class ratings and reviews</h2>
    <p className="muted">Rate the other participant after an attended, completed class. Each class can be reviewed once by each participant.</p>
    {eligible.data?.length ? <>
      <div className="field"><label>Completed class</label><select className="input" value={selected} onChange={e => { setSelected(e.target.value); setScores({}); }}><option value="">Choose a class</option>{eligible.data.map(c => <option key={c.id} value={c.id}>{c.subject} · {new Date(c.createdAt).toLocaleDateString('en-IN')}</option>)}</select></div>
      {selected && <><h3>Your ratings</h3>{categories.map(category => <div className="field" key={category}><label>{category}</label><div className="row" style={{ gap: 8 }}>{[1,2,3,4,5].map(n => <button type="button" key={n} className={scores[category] === n ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'} onClick={() => setScores(v => ({ ...v, [category]: n }))}>{n} ★</button>)}</div></div>)}
      <div className="field"><label>Written review (optional)</label><textarea className="input" rows={3} maxLength={1200} value={review} onChange={e => setReview(e.target.value)} /></div>
      <button className="btn btn-primary" disabled={send.isPending || categories.some(c => !scores[c])} onClick={submit}>Submit rating</button></>}
      {send.isError && <Alert kind="error">{(send.error as Error).message}</Alert>}
    </> : <Empty title="No ratings waiting" body="After an attended, completed class, you can rate the other participant here." />}
  </div></div>;
}

const stickerCollectionsUi = [
  { name: 'Bronze', emoji: '🥉', colors: ['#f5c28b','#9b572e'], art: ['🐻','🦊','🐼','🐸','🐵','🐯','🐨','🐰','🦁','🐙','🦋','🐢','🐬','🦄','🐣'] },
  { name: 'Silver', emoji: '🥈', colors: ['#e8edf5','#77869d'], art: ['🐺','🦢','🐧','🦭','🐱','🦝','🦈','🕊️','🐑','🦚','🐟','🐚','🪼','🐇','🦉'] },
  { name: 'Gold', emoji: '🥇', colors: ['#ffe89a','#c18412'], art: ['🌞','⭐','🌻','🐝','🦒','🦔','🦜','🦩','🦀','🍯','🌼','🦋','🐲','👑','🏆'] },
  { name: 'Diamond', emoji: '💎', colors: ['#c9f5ff','#398cb8'], art: ['🐬','🧊','🦄','🐳','🪼','🦚','💠','❄️','🦋','🐉','🌊','🪷','🔮','👸','💎'] },
  { name: 'Platinum', emoji: '🌈', colors: ['#e8dfff','#8063bd'], art: ['🦄','🪽','🌙','🪐','🦢','🦚','🧚','🔮','🌌','🦋','🐉','💫','🪄','👑','✨'] },
  { name: 'Master', emoji: '🧠', colors: ['#d7f5dc','#438b59'], art: ['🧠','📚','🎓','💡','🧩','🔬','🧪','🦉','✏️','🧮','🗝️','🧭','🏅','🚀','🌟'] },
  { name: 'Legend', emoji: '🏆', colors: ['#ffe0cf','#bb6342'], art: ['🦁','🐉','🦅','🛡️','⚔️','👑','🔥','🌠','🦖','🐲','🦄','🏆','🌋','💥','⭐'] },
  { name: 'Grandmaster', emoji: '♟️', colors: ['#d7e5ff','#4e69a7'], art: ['♟️','🏰','🧙','🪄','🧿','🗡️','🛡️','🐲','🦅','🧠','💎','🌌','⚡','👑','🏆'] },
  { name: 'Mythic', emoji: '🐉', colors: ['#f2d6ff','#9b55b7'], art: ['🐉','🦄','🧚','🧜','🧞','🪽','🔮','🌙','☄️','🪄','🦚','🪷','🦋','✨','👑'] },
  { name: 'Infinity', emoji: '♾️', colors: ['#c8f5f2','#258d89'], art: ['♾️','🌌','🌠','🪐','🚀','🌍','🌟','💫','☀️','🌙','🌀','🔭','🧬','💎','👑'] },
];

function StickerTile({ collection, index, earned, locked, selected, onClick }: { collection: any; index: number; earned?: boolean; locked?: boolean; selected?: boolean; onClick?: () => void }) {
  const [light, dark] = collection.colors;
  return <button type="button" onClick={onClick} disabled={locked || !onClick} title={locked ? 'Locked' : earned ? 'Collected' : 'Sticker ' + (index + 1)} style={{ minWidth: 0, border: earned ? '2px solid #f6c94b' : selected ? '3px solid #7c3aed' : '1px solid rgba(90,90,90,.16)', borderRadius: 16, padding: '10px 4px', background: locked ? 'linear-gradient(145deg,#e5e7eb,#cbd5e1)' : `linear-gradient(145deg,${light},white 55%,${light})`, boxShadow: earned ? '0 4px 0 #c99c37,0 7px 14px #0002' : selected ? '0 4px 0 #c4b5fd' : '0 3px 0 rgba(0,0,0,.12)', cursor: onClick && !locked ? 'pointer' : 'default', opacity: locked ? .62 : 1, transform: earned ? 'translateY(-1px)' : undefined }}>
    <div style={{ fontSize: 29, lineHeight: 1.35, filter: locked ? 'grayscale(1)' : 'none' }}>{locked ? '🔒' : collection.art[index]}</div>
    <div style={{ color: dark, fontSize: 10, fontWeight: 900 }}>#{String(index + 1).padStart(2,'0')}</div>
    {earned && <div style={{ fontSize: 10, color: '#8a5a00', fontWeight: 900 }}>COLLECTED</div>}
  </button>;
}

function TutorStickersTab() {
  const classesQuery = useClasses();
  const rosterQuery = useQuery<any>({ queryKey: ['tutor-sticker-roster'], queryFn: () => apiFetch('/stickers/tutor-roster'), retry: false });
  const [search, setSearch] = useState('');
  const [selectedStudent, setSelectedStudent] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedCollection, setSelectedCollection] = useState('Bronze');
  const [selectedSticker, setSelectedSticker] = useState<number | null>(null);
  const [previewCollection, setPreviewCollection] = useState('Bronze');
  const award = useAction((v: any) => apiFetch('/stickers/award', { method: 'POST', body: JSON.stringify(v) }), [keys.classes, keys.notifications]);
  if (classesQuery.isLoading || rosterQuery.isLoading) return <Loading />;
  if (classesQuery.isError || rosterQuery.isError) return <ErrorBox message="Could not load your student sticker records." retry={() => { classesQuery.refetch(); rosterQuery.refetch(); }} />;
  const completed = (classesQuery.data ?? []).filter(c => c.status === 'completed' && c.attended !== false);
  const roster = rosterQuery.data?.students ?? [];
  const filtered = roster.filter((s: any) => s.name.toLowerCase().includes(search.trim().toLowerCase()));
  const student = roster.find((s: any) => s.id === selectedStudent);
  const studentClasses = completed.filter(c => c.studentProfileId === selectedStudent);
  const collectionIndex = stickerCollectionsUi.findIndex(c => c.name === selectedCollection);
  const previousName = collectionIndex > 0 ? stickerCollectionsUi[collectionIndex - 1].name : null;
  const previousCount = previousName ? student?.stickers.filter((s: any) => s.collection === previousName).length ?? 0 : 15;
  const unlocked = collectionIndex === 0 || previousCount >= 15;
  const currentCollectionCount = student?.stickers.filter((s: any) => s.collection === selectedCollection).length ?? 0;
  const collection = stickerCollectionsUi.find(c => c.name === selectedCollection) ?? stickerCollectionsUi[0];
  const alreadyEarned = (index: number) => Boolean(student?.stickers.some((s: any) => s.code === `${collection.name.toLowerCase()}-${String(index + 1).padStart(2,'0')}`));
  const give = () => {
    if (!selectedClass || selectedSticker === null || alreadyEarned(selectedSticker)) return;
    award.mutate({ classSessionId: selectedClass, collection: collection.name, stickerCode: `${collection.name.toLowerCase()}-${String(selectedSticker + 1).padStart(2,'0')}` }, {
      onSuccess: () => { setSelectedSticker(null); rosterQuery.refetch(); }
    });
  };
  return <div className="stack">
    <div className="card form-card" style={{background:'linear-gradient(140deg,#e0f2fe,#f5e9ff 55%,#dcfce7)'}}>
      <h2 style={{fontSize:23}}>🎁 Tutor Sticker Studio</h2>
      <p>Search for a student you have taught, check their sticker collection and award a sticker after an attended class.</p>
      <div className="stat-grid">
        <div className="card stat"><span>👩‍🎓 Students attended</span><strong>{rosterQuery.data?.totals?.students ?? 0}</strong></div>
        <div className="card stat"><span>🎉 Got stickers</span><strong>{rosterQuery.data?.totals?.withStickers ?? 0}</strong></div>
        <div className="card stat"><span>🔒 No stickers yet</span><strong>{rosterQuery.data?.totals?.withoutStickers ?? 0}</strong></div>
      </div>
    </div>
    <div className="card form-card">
      <h3>🖼️ Sticker Gallery · Preview all designs</h3>
      <p className="muted small">Browse every sticker design in Class Avenue. This gallery is only for viewing; awarding stickers happens below.</p>
      <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}>
        {stickerCollectionsUi.map(item=><button type="button" key={item.name} onClick={()=>setPreviewCollection(item.name)} style={{textAlign:'left',border:previewCollection===item.name?'3px solid '+item.colors[1]:'1px solid var(--border)',borderRadius:12,padding:10,background:'linear-gradient(135deg,'+item.colors[0]+',white)',fontWeight:800}}>
          <span style={{fontSize:22,marginRight:7}}>{item.emoji}</span>{item.name}
        </button>)}
      </div>
      {(() => {
        const preview = stickerCollectionsUi.find(item=>item.name===previewCollection) ?? stickerCollectionsUi[0];
        return <>
          <div className="row-between" style={{marginTop:14}}><strong>{preview.emoji} {preview.name} stickers</strong><span className="pill">15 designs</span></div>
          <div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:9,marginTop:10}}>
            {preview.art.map((_,index)=><div key={preview.name+'-'+index} style={{minWidth:0,borderRadius:15,padding:'10px 4px',textAlign:'center',background:'linear-gradient(145deg,'+preview.colors[0]+',white 55%,'+preview.colors[0]+')',border:'1px solid '+preview.colors[1],boxShadow:'0 3px 0 #0002'}}>
              <div style={{fontSize:30,lineHeight:1.4}}>{preview.art[index]}</div>
              <div style={{fontSize:10,fontWeight:900,color:preview.colors[1]}}>#{String(index+1).padStart(2,'0')}</div>
            </div>)}
          </div>
        </>;
      })()}
    </div>
    <div className="card form-card">
      <h3>1. Find your student</h3>
      <input className="input" value={search} onChange={e=>setSearch(e.target.value)} placeholder="🔎 Search student by name..." />
      <div className="stack" style={{gap:7,marginTop:10,maxHeight:230,overflowY:'auto'}}>
        {filtered.map((s:any)=><button type="button" key={s.id} onClick={()=>{setSelectedStudent(s.id);setSelectedClass('');setSelectedSticker(null);}} style={{textAlign:'left',border:selectedStudent===s.id?'2px solid #7c3aed':'1px solid var(--border)',borderRadius:13,padding:11,background:selectedStudent===s.id?'#f5f3ff':'var(--surface)'}}>
          <div className="row-between"><strong>{s.name}</strong><span className="pill">{s.stickerCount} stickers</span></div>
          <span className="muted small">{s.attendedClasses} attended classes · {s.stickerCount?'Has stickers':'Not awarded yet'}</span>
        </button>)}
        {!filtered.length&&<p className="muted small">No attended students match that name.</p>}
      </div>
    </div>
    {student&&<div className="card form-card">
      <h3>2. {student.name}'s sticker record</h3>
      <div className="row" style={{gap:8,flexWrap:'wrap'}}><span className="pill pill-blue">{student.attendedClasses} attended classes</span><span className="pill pill-green">{student.stickerCount} stickers received</span></div>
      <p className="muted small">All stickers this student has received:</p>
      {student.stickers.length?<div className="stack" style={{gap:7}}>{student.stickers.map((s:any,i:number)=>{
        const ui=stickerCollectionsUi.find(x=>x.name===s.collection)??stickerCollectionsUi[0];
        const n=Math.max(1,Number(s.code.split('-')[1])-1);
        return <div className="row" key={s.code+'-'+i} style={{gap:10,padding:8,borderRadius:12,background:'var(--surface)'}}><span style={{fontSize:27}}>{ui.art[n]}</span><div className="item-body"><strong>{s.collection} · Sticker {n+1}</strong><div className="muted small">Awarded {when(s.awardedAt)}</div></div></div>;
      })}</div>:<p className="muted small">This student has not received any stickers yet.</p>}
      <h3 style={{marginTop:18}}>3. Choose an attended class</h3>
      <select className="input" value={selectedClass} onChange={e=>{setSelectedClass(e.target.value);setSelectedSticker(null);}}>
        <option value="">Choose a completed class</option>
        {studentClasses.map(c=><option key={c.id} value={c.id}>{c.subject} · {when(c.createdAt)}</option>)}
      </select>
      <h3 style={{marginTop:18}}>4. Choose an unlocked collection</h3>
      <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}>
        {stickerCollectionsUi.map((item,i)=>{
          const prev=i?student.stickers.filter((s:any)=>s.collection===stickerCollectionsUi[i-1].name).length:15;
          const canOpen=i===0||prev>=15;
          const owned=student.stickers.filter((s:any)=>s.collection===item.name).length;
          return <button type="button" key={item.name} disabled={!canOpen} onClick={()=>{setSelectedCollection(item.name);setSelectedSticker(null);}} style={{textAlign:'left',border:selectedCollection===item.name?'3px solid '+item.colors[1]:'1px solid var(--border)',borderRadius:13,padding:10,background:canOpen?'linear-gradient(135deg,'+item.colors[0]+',white)':'#e2e8f0',opacity:canOpen?1:.65}}>
            <div className="row-between"><span style={{fontSize:25}}>{canOpen?item.emoji:'🔒'}</span><span className="muted small">{owned}/15</span></div><strong>{item.name}</strong><div className="muted small">{canOpen?'Tap to open':'Unlock previous collection first'}</div>
          </button>;
        })}
      </div>
      <h3 style={{marginTop:18}}>5. {collection.name} stickers</h3>
      {!unlocked?<Alert kind="info">Complete all 15 stickers in the previous collection first.</Alert>:<div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:9}}>
        {collection.art.map((_,index)=><StickerTile key={index} collection={collection} index={index} earned={alreadyEarned(index)} selected={selectedSticker===index} locked={alreadyEarned(index)} onClick={()=>setSelectedSticker(index)} />)}
      </div>}
      {selectedSticker!==null&&<div className="card" style={{padding:13,marginTop:12}}>
        <div className="row" style={{gap:10}}><span style={{fontSize:36}}>{collection.art[selectedSticker]}</span><div><strong>{collection.name} Sticker {selectedSticker+1}</strong><p className="muted small">Award to {student.name}</p></div></div>
        <button className="btn btn-primary" disabled={!selectedClass||award.isPending||!unlocked} onClick={give}>Give sticker to {student.name}</button>
      </div>}
      {award.isError&&<Alert kind="error">{(award.error as Error).message}</Alert>}
      {award.isSuccess&&<Alert kind="ok">Sticker awarded successfully!</Alert>}
    </div>}
    <div className="card form-card"><h3>📋 Student sticker overview</h3><p className="muted small">Students you attended, how many stickers they have, and who is still waiting.</p>
      <div className="stack">{roster.map((s:any)=><div className="row-between" key={s.id} style={{padding:'9px 0',borderBottom:'1px solid var(--border)'}}><div><strong>{s.name}</strong><div className="muted small">{s.attendedClasses} attended classes · {s.stickerCount?'Received stickers':'No stickers yet'}</div></div><span className="pill">{s.stickerCount} 🎟️</span></div>)}</div>
    </div>
  </div>;
}

function StudentStickersTab() {
  const q = useQuery<any>({ queryKey: ['my-stickers'], queryFn: () => apiFetch('/stickers'), retry: false });
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox message="Could not load your sticker collection." retry={() => q.refetch()} />;
  const data=q.data??{}, collections=data.collections??[];
  const active=collections.find((c:any)=>!c.complete)??collections[collections.length-1];
  const ui=stickerCollectionsUi.find(c=>c.name===active?.name)??stickerCollectionsUi[0];
  const earned=active?.stickers?.filter((s:any)=>s.earned)??[];
  const nextIndex=active?.stickers?.findIndex((s:any)=>!s.earned)??-1;
  const completedWorlds=collections.filter((c:any)=>c.complete).length;
  return <div className="stack">
    <div className="card form-card" style={{background:'linear-gradient(140deg,#e0f2fe,#f5e9ff 55%,#dcfce7)'}}>
      <h2 style={{fontSize:24}}>🕹️ My Sticker World</h2>
      <p>Your tutor gives you special stickers after classes. Collect all 15 in one world to unlock the next one!</p>
      <div className="stat-grid"><div className="card stat"><span>⭐ Stickers collected</span><strong>{data.total??0}</strong></div><div className="card stat"><span>🏆 Worlds completed</span><strong>{completedWorlds}</strong></div></div>
    </div>
    {active&&<div className="card form-card">
      <div className="row-between"><h3 style={{margin:0}}>{ui.emoji} {active.name} Collection</h3><span className="pill">{active.earnedCount}/15</span></div>
      <p className="muted small">{active.complete?'Amazing! You unlocked the next sticker world.':active.name==='Bronze'?'Your first world is Bronze. Your next sticker is waiting for your tutor to award it.':'You unlocked this world by completing the previous collection.'}</p>
      <div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:10}}>
        {earned.map((sticker:any)=>{
          const index=active.stickers.findIndex((s:any)=>s.code===sticker.code);
          return <div key={sticker.code} style={{borderRadius:16,padding:'10px 4px',textAlign:'center',background:'linear-gradient(145deg,'+ui.colors[0]+',white 55%,'+ui.colors[0]+')',border:'2px solid '+ui.colors[1],boxShadow:'0 4px 0 #0002'}}><div style={{fontSize:30}}>{ui.art[index]}</div><div style={{fontSize:10,fontWeight:900,color:ui.colors[1]}}>UNLOCKED</div></div>;
        })}
        {!active.complete&&<div style={{borderRadius:16,padding:'10px 4px',textAlign:'center',background:'linear-gradient(145deg,#e2e8f0,#cbd5e1)',border:'2px dashed #64748b',boxShadow:'0 4px 0 #0002'}}><div style={{fontSize:30,filter:'blur(3px) grayscale(1)',opacity:.75}}>{ui.art[Math.max(0,nextIndex)]}</div><div style={{fontSize:20,marginTop:-5}}>🔒</div><div style={{fontSize:10,fontWeight:900,color:'#475569'}}>HIDDEN</div></div>}
      </div>
      <p className="muted small" style={{marginTop:12}}>{active.earnedCount} of 15 revealed. The next sticker stays blurred and locked until your tutor awards it.</p>
    </div>}
    {active?.complete&&<div className="card form-card"><h3>🎉 All sticker worlds completed!</h3><p>Fantastic collecting! More sticker worlds will appear here as Class Avenue adds them.</p></div>}
  </div>;
}

function TutorCertificateTab() {
  const q = useQuery<any>({ queryKey: ['my-experience-certificate'], queryFn: () => apiFetch('/tutor/certificate'), retry: false });
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox message="Could not load your certificate details." retry={() => q.refetch()} />;
  if (!q.data?.certificateIssuedAt) return <div className="card form-card"><h2>Teaching Experience Certificate</h2><p>Your certificate will be available after you complete 100 verified teaching hours and the Class Avenue admin approves it.</p><p><strong>{Math.round((q.data?.hours ?? 0) * 10) / 10} / 100 hours</strong></p></div>;
  return <div className="card form-card" id="Class Avenue-certificate"><div style={{ border: '6px double #b58b45', padding: 28, textAlign: 'center' }}><strong style={{ fontSize: 24 }}>Class Avenue.</strong><h2>Teaching Experience Certificate</h2><p>This is to certify that</p><h2>{q.data.name}</h2><p>has completed at least <strong>100 verified teaching hours</strong> on Class Avenue.</p><p>Issued on {fmtDate(q.data.certificateIssuedAt)}</p><p>Learn. Teach. Grow.</p><p>Authorised by Class Avenue</p></div><button className="btn btn-primary" style={{ marginTop: 14 }} onClick={() => window.print()}>Print / Save as PDF</button></div>;
}

/* ================= Applications ================= */
function ApplicationsTab({ role }: { role: string }) {
  const q = useListMyApplications();
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox retry={() => q.refetch()} />;
  return q.data?.length
    ? <div className="stack">{q.data.map((a) => <ApplicationRow key={a.id} app={a} ownerView={role !== 'tutor'} />)}</div>
    : role === 'tutor'
      ? <Empty title="No applications yet" body="Find students who need a tutor and apply for free." cta="Find students" href="/requirements" />
      : <Empty title="No applications yet" body="Post what you need and tutors will apply." cta="Post a requirement" href="/requirements/new" />;
}

/* ================= Help (report a problem) ================= */
function HelpTab() {
  const issues = useIssues();
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');
  const send = useAction((v: any) => apiFetch('/issues', { method: 'POST', body: JSON.stringify(v) }), [keys.issues]);
  return (
    <div className="stack">
      <form className="card form-card" onSubmit={(e) => { e.preventDefault(); send.mutate({ subject, details }, { onSuccess: () => { setSubject(''); setDetails(''); } }); }}>
        <h2 style={{ fontSize: 20 }}>Report a problem</h2>
        <p className="muted">Tell us what went wrong. The Class Avenue team will look into it and reply here.</p>
        <div className="field"><label>What is the problem?</label><input required value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={150} /></div>
        <div className="field"><label>More details <span className="optional-tag">optional</span></label><textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={2000} /></div>
        {send.isSuccess && <Alert kind="ok"><Check size={16} />Thank you. We received your report.</Alert>}
        {send.isError && <Alert kind="error">{(send.error as Error).message}</Alert>}
        <button className="btn btn-primary" disabled={send.isPending || !subject.trim()}>Send report</button>
        <p className="muted small">In a hurry? <Link href="/contact" className="chip">Contact us</Link></p>
      </form>
      {issues.data?.map((i) => (
        <div className="card item" key={i.id}><div className="item-body">
          <div className="row-between"><h3>{i.subject}</h3><Pill status={i.status} /></div>
          {i.details && <p className="muted">{i.details}</p>}
          {i.adminNote && <Alert kind="info">Class Avenue team: {i.adminNote}</Alert>}
          <span className="muted small">{fmtDate(i.createdAt)}</span>
        </div></div>
      ))}
    </div>
  );
}


/* ================= Phone notifications ================= */
function PhonePushSettings() {
  const [status, setStatus] = useState('Checking notification support…');
  const [busy, setBusy] = useState(false);
  const [supported, setSupported] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    const check = async () => {
      const ok = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
      if (!active) return;
      setSupported(ok);
      if (!ok) { setStatus('Phone notifications are not supported by this browser.'); return; }
      const denied = Notification.permission === 'denied';
      setPermissionDenied(denied);
      if (denied) { setEnabled(false); setStatus('Notifications are blocked in your browser settings.'); return; }
      try {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (!active) return;
        setEnabled(Boolean(subscription));
        setStatus(subscription
          ? 'Phone notifications are enabled for this account.'
          : 'Phone notifications are off. Enable them to receive Class Avenue alerts on your phone.');
      } catch {
        if (active) setStatus('Could not check phone notification settings. Please try again.');
      }
    };
    void check();
    return () => { active = false; };
  }, []);

  const enable = async () => {
    setBusy(true);
    setStatus('');
    try {
      if (!supported) throw new Error('This browser does not support push notifications.');
      const permission = await Notification.requestPermission();
      setPermissionDenied(permission === 'denied');
      if (permission !== 'granted') throw new Error('Please allow notifications in your browser.');
      const { publicKey } = await apiFetch<{ publicKey: string }>('/push/public-key');
      if (!publicKey) throw new Error('Phone notifications are not configured on the Class Avenue server yet.');
      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      const subscription = existing ?? await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), (ch) => ch.charCodeAt(0)),
      });
      await apiFetch('/push/subscribe', { method: 'POST', body: JSON.stringify({ subscription: subscription.toJSON() }) });
      setEnabled(true);
      setStatus('Phone notifications are enabled for this account.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not enable notifications. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    setStatus('');
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await apiFetch('/push/subscribe', { method: 'DELETE', body: JSON.stringify({ endpoint: subscription.endpoint }) });
        await subscription.unsubscribe();
      }
      setEnabled(false);
      setStatus('Phone notifications are disabled. In-app notifications will continue to work.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not disable phone notifications. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card form-card" style={{ marginBottom: 20 }}>
      <h2 style={{ fontSize: 19 }}>Phone notifications</h2>
      <p className="muted">Allow Class Avenue to send messages, class updates and other important alerts to your phone, even when the app is closed.</p>
      <button type="button" className={enabled ? 'btn btn-ghost' : 'btn btn-primary'} disabled={busy || !supported || permissionDenied} onClick={enabled ? disable : enable}>
        {busy ? 'Please wait…' : enabled ? 'Disable Phone Notifications' : 'Enable Phone Notifications'}
      </button>
      {status && <p className="muted small" role="status" style={{ marginTop: 10 }}>{status}</p>}
    </div>
  );
}

function TutorPaymentBillsTab() {
  const bills = useQuery<any[]>({ queryKey: ['tutor-payout-bills'], queryFn: () => apiFetch('/tutor/payout-bills'), retry: false });
  const [selected, setSelected] = useState<any>(null);
  return <div className="stack">
    <div><h2>Payment bills from Class Avenue</h2><p className="muted">Your official records of payments made by Class Avenue to you. Each bill shows which student's or parent's fees the payment relates to.</p></div>
    {bills.isLoading ? <Loading /> : bills.isError ? <ErrorBox message="Could not load your payment bills." retry={() => bills.refetch()} /> : !bills.data?.length ? <Empty title="No tutor payment bills yet" body="When Class Avenue records a payment to you, your bill will appear here." /> :
      <div className="stack"><h3>Your bills ({bills.data.length})</h3><div className="table-wrap"><table><thead><tr>{['Bill number','Date','Student fee source','Amount','Status',''].map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>
        {bills.data.map(p => <tr key={p.id}><td><strong>{p.billNumber}</strong></td><td>{fmtDate(p.createdAt)}</td><td>{p.studentName}</td><td>₹{Number(p.amount).toFixed(2)}</td><td><Pill status={p.status} /></td><td><button className="btn btn-soft btn-sm" onClick={() => setSelected(p)}>View / print</button></td></tr>)}
      </tbody></table></div></div>}
    {selected && <div className="modal-back" onClick={() => setSelected(null)}><div className="modal" onClick={e => e.stopPropagation()}>
      <div className="row-between" style={{marginBottom:14}}><h2>Class Avenue payment bill</h2><button className="btn btn-soft btn-sm" onClick={() => setSelected(null)}>Close</button></div>
      <div className="bill"><div className="row-between"><strong style={{fontSize:20}}>Class Avenue.</strong><span className="muted">{selected.billNumber}</span></div>
        <p className="muted small">Date: {fmtDate(selected.createdAt)}</p><table><tbody>
          <tr><td>Paid by</td><td>Class Avenue</td></tr><tr><td>Student / parent fee source</td><td>{selected.studentName}</td></tr>
          <tr><td>Amount paid to you</td><td>₹{Number(selected.amount).toFixed(2)}</td></tr><tr><td>Payment method</td><td>{selected.method}</td></tr>
          <tr><td>Transaction reference</td><td>{selected.reference || '—'}</td></tr><tr><td>Note</td><td>{selected.note || '—'}</td></tr><tr><td>Status</td><td>Paid by Class Avenue</td></tr>
        </tbody></table></div>
      <button className="btn btn-primary btn-block" style={{marginTop:14}} onClick={() => window.print()}><FilePlus2 size={16}/>Print / save as PDF</button>
    </div></div>}
  </div>;
}

function PayFeesTab() {
  const methods = useQuery<{ id: string; name: string; instructions: string; upiId?: string; qrCodeDataUrl?: string; enabled: boolean }[]>({ queryKey: ['public-payment-methods'], queryFn: () => apiFetch('/payment-methods'), retry: false });
  const gateway = useQuery<{ enabled: boolean; mode: string }>({ queryKey: ['razorpay-public-status'], queryFn: () => apiFetch('/payments/razorpay/status'), retry: false });
  const tutors = useQuery<{ id: string; name: string; hourlyFee: number }[]>({ queryKey: ['payment-tutors'], queryFn: () => apiFetch('/payment-tutors'), retry: false });
  const [tutorId, setTutorId] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [bill, setBill] = useState('');
  const [manualMethod, setManualMethod] = useState('');
  const [reference, setReference] = useState('');
  const [manualMessage, setManualMessage] = useState('');
  const [manualError, setManualError] = useState('');
  const submitManual = async () => {
    setBusy(true); setManualError(''); setManualMessage('');
    try {
      const result = await apiFetch<{ billNumber: string; message: string }>('/payments/manual-submission', { method: 'POST', body: JSON.stringify({ tutorId, amount: Number(amount), method: manualMethod, reference }) });
      setManualMessage(result.message + ' Reference record: ' + result.billNumber);
      setReference('');
    } catch (e) { setManualError(e instanceof Error ? e.message : 'Could not submit payment details.'); }
    finally { setBusy(false); }
  };
  const startCheckout = async () => {
    setBusy(true); setError(''); setMessage(''); setBill('');
    try {
      if (!(window as any).Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const existing = document.querySelector('script[data-learnora-razorpay]') as HTMLScriptElement | null;
          if (existing) { existing.addEventListener('load', () => resolve(), { once: true }); existing.addEventListener('error', () => reject(new Error('Could not load secure checkout.')), { once: true }); return; }
          const script = document.createElement('script'); script.src = 'https://checkout.razorpay.com/v1/checkout.js'; script.async = true; script.dataset.learnoraRazorpay = 'true'; script.onload = () => resolve(); script.onerror = () => reject(new Error('Could not load secure checkout.')); document.body.appendChild(script);
        });
      }
      const order = await apiFetch<{ orderId: string; amount: number; currency: string; keyId: string; tutorName: string }>('/payments/razorpay/order', { method: 'POST', body: JSON.stringify({ tutorId, amount: Number(amount) }) });
      const checkout = new (window as any).Razorpay({
        key: order.keyId, order_id: order.orderId, amount: order.amount, currency: order.currency,
        name: 'Class Avenue', description: 'Tutor fees · ' + order.tutorName,
        theme: { color: '#3157a4' },
        handler: async (response: any) => {
          try {
            const verified = await apiFetch<{ billNumber: string; amount: number }>('/payments/razorpay/verify', { method: 'POST', body: JSON.stringify(response) });
            setBill(verified.billNumber); setMessage('Payment received and verified. Your bill is recorded in Class Avenue.');
          } catch (e) { setError(e instanceof Error ? e.message : 'Payment verification failed. Contact Class Avenue admin with your Razorpay receipt.'); }
          finally { setBusy(false); }
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      checkout.on('payment.failed', (response: any) => { setError(response?.error?.description || 'Payment failed. You can try again.'); setBusy(false); });
      checkout.open();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start payment. Please try again.');
      setBusy(false);
    }
  };
  if (methods.isLoading || gateway.isLoading || tutors.isLoading) return <Loading />;
  return <div className="page-narrow"><div className="card form-card">
    <h2>Pay Fees</h2>
    <p className="muted">Choose your tutor and pay securely. Online payments are recorded automatically after Razorpay confirms them.</p>
    {gateway.data?.enabled && <div className="card form-card">
      <h3>Pay online with Razorpay</h3>
      <div className="field"><label>Choose tutor</label><select value={tutorId} onChange={e => { setTutorId(e.target.value); const selected = tutors.data?.find(t => t.id === e.target.value); if (selected?.hourlyFee) setAmount(String(selected.hourlyFee)); }}><option value="">Select a tutor</option>{tutors.data?.map(t => <option key={t.id} value={t.id}>{t.name} · ₹{t.hourlyFee}/hour</option>)}</select></div>
      <div className="field"><label>Amount (₹)</label><input type="number" min="1" max="1000000" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} placeholder="Enter agreed fee" /></div>
      {amount && Number(amount) > 0 && <p className="muted small">Class Avenue fee (5%): ₹{(Number(amount)*0.05).toFixed(2)} · Tutor share (95%): ₹{(Number(amount)*0.95).toFixed(2)}</p>}
      {error && <Alert kind="error">{error}</Alert>}
      {message && <Alert kind="ok">{message}{bill ? ' Bill: '+bill : ''}</Alert>}
      <button className="btn btn-primary" disabled={busy || !tutorId || !Number.isFinite(Number(amount)) || Number(amount) <= 0} onClick={startCheckout}>{busy ? 'Opening secure checkout…' : 'Pay securely with Razorpay'}</button>
      <p className="muted small">You will be redirected to Razorpay's secure payment window. Class Avenue records payment only after verification.</p>
    </div>}
    {methods.data?.length ? <div className="stack"><h3>Other payment options</h3>{methods.data.map(method => <div className="card form-card" key={method.id}><h3>{method.name}</h3>{method.upiId && <><p><strong>💳 UPI ID:</strong> {method.upiId}</p>{method.qrCodeDataUrl && <div className="stack"><p><strong>📷 Scan this QR code to pay</strong></p><img src={method.qrCodeDataUrl} alt="Class Avenue UPI payment QR code" style={{ width: 220, maxWidth: "100%", alignSelf: "center", borderRadius: 12 }} /></div>}<a className="btn btn-primary btn-block" href={`upi://pay?pa=${encodeURIComponent(method.upiId)}&pn=${encodeURIComponent('Class Avenue')}&cu=INR${Number(amount)>0?`&am=${encodeURIComponent(Number(amount).toFixed(2))}`:''}`}>Pay with UPI (Google Pay / other UPI apps)</a><p className="muted small">Your phone will open an available UPI app. Choose Google Pay to complete payment.</p></>}{method.instructions && <p style={{ whiteSpace: 'pre-wrap' }}>📝 {method.instructions}</p>}</div>)}<div className="card form-card"><h3>Submit payment reference</h3><p className="muted small">After paying by UPI or bank transfer, enter the details below. Class Avenue will verify your payment and then send confirmation.</p><div className="field"><label>Choose tutor</label><select value={tutorId} onChange={e => setTutorId(e.target.value)}><option value="">Select a tutor</option>{tutors.data?.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div><div className="field"><label>Amount paid (₹)</label><input type="number" min="1" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} placeholder="Enter amount paid" /></div><div className="field"><label>Payment method</label><select value={manualMethod} onChange={e => setManualMethod(e.target.value)}><option value="">Choose method</option>{methods.data.map(m => <option key={m.id} value={m.name}>{m.name}</option>)}</select></div><div className="field"><label>UPI / bank reference number (UTR)</label><input value={reference} onChange={e => setReference(e.target.value)} placeholder="Enter transaction reference number" /></div>{manualError && <Alert kind="error">{manualError}</Alert>}{manualMessage && <Alert kind="ok">{manualMessage}</Alert>}<button type="button" className="btn btn-primary" disabled={busy || !tutorId || !(Number(amount)>0) || !manualMethod || !reference.trim()} onClick={submitManual}>{busy ? 'Submitting…' : 'Submit payment reference'}</button></div></div> : null}
    {!gateway.data?.enabled && !methods.data?.length && <Alert kind="info">Payment options are not available yet. Please do not send money to anyone claiming to collect Class Avenue fees.</Alert>}
  </div></div>;
}

function OfflineOpportunityTab() {
 const q=useQuery<any>({queryKey:['tutor-offline-opportunity'],queryFn:()=>apiFetch('/offline-opportunity'),retry:false});
 const [f,setF]=useState({phone:'',email:'',qualification:'',experience:'',availability:'',note:''});
 const [cv,setCv]=useState<{name:string;data:string}|null>(null);
 const apply=useAction((v:any)=>apiFetch('/offline-opportunity/apply',{method:'POST',body:JSON.stringify(v)}),[['tutor-offline-opportunity']]);
 if(q.isLoading)return <Loading/>;
 if(q.isError)return <ErrorBox message="Could not load this opportunity." retry={()=>q.refetch()}/>;
 const o=q.data?.offer;if(!o)return null;
 const chooseCv=(file?:File)=>{if(!file){setCv(null);return;}if(file.size>5*1024*1024){setCv(null);return;}const reader=new FileReader();reader.onload=()=>setCv({name:file.name,data:String(reader.result)});reader.readAsDataURL(file);};
 return <div className="stack">
 <div className="card form-card"><h2>{o.title}</h2><p className="muted">Class Avenue offline teaching opportunity</p>
 <p style={{whiteSpace:'pre-wrap'}}>{o.description}</p>
 {[['Centre location',o.location],['Subjects',o.subjects],['Qualifications',o.qualifications],['Working hours',o.workHours],['Salary / payment',o.compensation],['Vacancies',o.vacancies],['Joining date',o.joiningDate],['Application deadline',o.deadline],['Additional information',o.contactNote]].filter(x=>x[1]).map(([k,v])=><p key={k}><strong>{k}: </strong>{v}</p>)}
 </div>
 {q.data.hasApplied?<Alert kind="ok">Your application has been submitted. Class Avenue will contact you if you are shortlisted.</Alert>:
 <form className="card form-card" onSubmit={e=>{e.preventDefault();if(!cv?.data)return;apply.mutate({...f,cvName:cv.name,cvData:cv.data});}}>
 <h2 style={{fontSize:19}}>Apply for this offline tutor role</h2><p className="muted">Share your details and upload your CV. Your application will be sent privately to Class Avenue admin.</p>
 <div className="field"><label>Phone number</label><input required value={f.phone} onChange={e=>setF({...f,phone:e.target.value})} maxLength={40}/></div>
 <div className="field"><label>Email address</label><input required type="email" value={f.email} onChange={e=>setF({...f,email:e.target.value})} maxLength={160}/></div>
 <div className="field"><label>Qualification</label><input required value={f.qualification} onChange={e=>setF({...f,qualification:e.target.value})} placeholder="Degree, college / university"/></div>
 <div className="field"><label>Teaching experience</label><textarea value={f.experience} onChange={e=>setF({...f,experience:e.target.value})} placeholder="Mention experience or write Fresher."/></div>
 <div className="field"><label>Availability / preferred working hours</label><input value={f.availability} onChange={e=>setF({...f,availability:e.target.value})}/></div>
 <div className="field"><label>Other details</label><textarea value={f.note} onChange={e=>setF({...f,note:e.target.value})}/></div>
 <div className="field"><label>Upload CV (PDF or Word, maximum 5 MB)</label><input required type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e=>chooseCv(e.target.files?.[0])}/>{cv&&<small className="muted">Selected: {cv.name}</small>}</div>
 {apply.isError&&<Alert kind="error">{(apply.error as Error).message}</Alert>}
 <button className="btn btn-primary" disabled={apply.isPending||!cv}>{apply.isPending?'Submitting…':'Submit application'}</button>
 </form>}
 </div>;
}

/* ================= The page ================= */
function Hub({ profile }: { profile: any }) {
  const search = useSearch();
  const [, go] = useLocation();
  const summary = useSummary(true);
  const offlineOpportunity = useQuery<any>({ queryKey: ['tutor-offline-opportunity'], queryFn: () => apiFetch('/offline-opportunity'), enabled: profile.role === 'tutor', retry: false });
  const dash = useGetAccountDashboard();
  const role = profile.role as string;
  const tab = new URLSearchParams(search).get('tab') ?? 'classes';
  const badges: Record<string, number> = { classes: summary.data?.pendingClassRequests ?? 0, messages: summary.data?.unreadMessages ?? 0, notices: summary.data?.unreadNotifications ?? 0 };
  const tabs = [['classes', 'Class requests'], ['attendance', 'Attendance'], ['messages', 'Messages'], ['notices', 'Notifications'], ['achievements', 'Achievements'], ['feedback', 'Ratings'], ...(role !== 'tutor' ? [['stickers', 'Stickers'] as const] : [['stickers', 'Give Student Stickers'] as const]), ...(role === 'tutor' ? [['tutorBills', 'Payment Bills'] as const, ['certificate', 'Experience Certificate'] as const, ...(offlineOpportunity.data?.offer ? [['offlineOpportunity', 'Offline Opportunities'] as const] : [])] : []), ['applications', 'Applications'], ...(role === 'tutor' ? [] : [['fees', 'Pay Fees'] as const]), ['details', 'My details'], ['help', 'Help']] as const;
  return (
    <div className="page-wrap page">
      <div className="card card-pad row" style={{ marginBottom: 20, flexWrap: 'nowrap' }}>
        <Avatar name={profile.displayName} photo={profile.tutorProfile?.photoUrl} large />
        <div className="grow"><h1 className="page-title" style={{ fontSize: 26 }}>Hi, {(typeof profile.displayName === 'string' ? profile.displayName.trim().split(/\s+/)[0] : '') || 'there'}</h1>
          <div className="row" style={{ gap: 8, marginTop: 6 }}><span className="pill pill-blue">{roleLabel(role)}</span><span className="muted small">{[profile.city, profile.state].filter(Boolean).join(', ')}</span></div></div>
        {role === 'tutor' ? <Link href="/requirements" className="btn btn-primary hide-mobile"><Search size={16} />Find students</Link>
          : <Link href="/tutors" className="btn btn-primary hide-mobile"><Search size={16} />Find a tutor</Link>}
        {role !== 'tutor' && <Link href="/requirements/new" className="btn btn-ghost hide-mobile"><FilePlus2 size={16} />Post requirement</Link>}
      </div>
      {role === 'tutor' && <div style={{ marginBottom: 20 }}><CertBanner signedIn hours={dash.data?.teachingHours ?? 0} /></div>}
      <PhonePushSettings />
      <div style={{ marginBottom: 16 }}><Alert kind="info"><MessageCircle size={16} />Messages and class requests appear below, and we also send you a notification when you get a new one.</Alert></div>
      <div className="tabs" role="tablist">
        {tabs.map(([key, label]) => (
          <button key={key} role="tab" aria-selected={tab === key} className={`tab ${tab === key ? 'active' : ''}`} onClick={() => go(`/profile?tab=${key}`, { replace: true })}>
            {key === 'help' && <LifeBuoy size={15} />}{label}{badges[key] > 0 && <span className="badge-dot">{badges[key]}</span>}
          </button>
        ))}
      </div>
      {tab === 'classes' && <ClassesTab role={role} />}
      {tab === 'attendance' && <ClassesTab role={role} attendanceOnly />}
      {tab === 'messages' && <MessagesTab />}
      {tab === 'notices' && <NoticesTab />}
      {tab === 'achievements' && <AchievementsTab role={role} />}
      {tab === 'feedback' && <FeedbackTab role={role} />}
      {tab === 'stickers' && (role === 'tutor' ? <TutorStickersTab /> : <StudentStickersTab />)}
      {tab === 'certificate' && role === 'tutor' && <TutorCertificateTab />}
      {tab === 'tutorBills' && role === 'tutor' && <TutorPaymentBillsTab />}
      {tab === 'offlineOpportunity' && role === 'tutor' && offlineOpportunity.data?.offer && <OfflineOpportunityTab />}
      {tab === 'applications' && <ApplicationsTab role={role} />}
      {tab === 'fees' && role !== 'tutor' && <PayFeesTab />}
      {tab === 'details' && <div className="page-narrow"><DetailsForm existing={profile} /></div>}
      {tab === 'help' && <div className="page-narrow"><HelpTab /></div>}
    </div>
  );
}

function ProfileInner() {
  const q = useGetAccountProfile({ query: { queryKey: getGetAccountProfileQueryKey(), retry: false } });
  if (q.isLoading) return <div className="page-wrap page"><Loading /></div>;
  if (errStatus(q.error) === 404 || (!q.data && !q.isError)) {
    return <div className="page-wrap page page-narrow"><PageHead title="Welcome to Class Avenue" sub="Tell us a little about yourself to get started." /><DetailsForm /></div>;
  }
  if (q.isError || !q.data) return <div className="page-wrap page"><ErrorBox message="We could not load your profile." retry={() => q.refetch()} /></div>;
  return <Hub profile={q.data} />;
}

export default function ProfilePage() {
  return <Shell><AuthGate><ProfileInner /></AuthGate></Shell>;
}
