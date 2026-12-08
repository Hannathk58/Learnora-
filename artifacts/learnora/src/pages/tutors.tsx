import { type FormEvent, type ReactNode, useMemo, useState } from 'react';
import { Link } from 'wouter';
import { useAuth } from '@clerk/react';
import { useQuery } from '@tanstack/react-query';
import { CalendarPlus, Clock3, GraduationCap, IndianRupee, Languages, MapPin, MessageCircle, Search, ShieldCheck, Star, Video } from 'lucide-react';
import {
  getGetAccountProfileQueryKey, getGetTutorQueryKey, useGetAccountProfile, useGetTutor, useListSubjects, useListTutors,
} from '@workspace/api-client-react';
import { Alert, Avatar, Empty, ErrorBox, Loading, PageHead, Shell } from '@/components/kit';
import { apiFetch, keys, useAction } from '@/lib/api';

export function TutorCard({ tutor }: { tutor: any }) {
  return (
    <Link href={`/tutors/${tutor.id}`} className="card card-link tutor-card" data-testid={`card-tutor-${tutor.id}`}>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <Avatar name={tutor.displayName} photo={tutor.photoUrl} />
        <div className="grow">
          <h3>{tutor.displayName} {tutor.verificationStatus === 'verified' && <ShieldCheck size={16} color="#12935b" />}</h3>
          <p className="muted small">{tutor.education || 'Tutor'}</p>
        </div>
      </div>
      <div className="chips">{(tutor.subjects ?? []).slice(0, 3).map((s: string) => <span className="chip" key={s}>{s}</span>)}</div>
      <div className="meta-line">
        {(tutor.city || tutor.state) && <span><MapPin size={14} />{[tutor.city, tutor.state].filter(Boolean).join(', ')}</span>}
        {Number(tutor.rating) > 0 && <span><Star size={14} />{Number(tutor.rating).toFixed(1)} ({tutor.reviewCount})</span>}
      </div>
      <div className="row-between"><span><strong>₹{tutor.hourlyFee}</strong> <span className="muted small">/ hour</span></span><span className="btn btn-soft btn-sm">View</span></div>
    </Link>
  );
}

export function SearchPage() {
  const initial = new URLSearchParams(window.location.search);
  const [f, setF] = useState({ q: initial.get('q') ?? '', subject: initial.get('subject') ?? '', mode: initial.get('mode') ?? '', maxFee: initial.get('maxFee') ?? '' });
  const params = useMemo(() => ({
    ...(f.q.trim() ? { q: f.q.trim() } : {}), ...(f.subject ? { subject: f.subject } : {}), ...(f.mode ? { mode: f.mode } : {}),
    ...(f.maxFee ? { maxFee: Number(f.maxFee) } : {}),
  }) as any, [f]);
  const tutors = useListTutors(params);
  const subjects = useListSubjects();
  return (
    <Shell>
      <div className="page-wrap page">
        <PageHead title="Find a tutor" sub="Search by subject, place or budget." />
        <div className="search-layout">
          <aside className="card filters">
            <div className="field"><label>Name, subject or city</label><input value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="e.g. Maths, Pune" data-testid="input-tutor-search" /></div>
            <div className="field"><label>Subject</label>
              <select value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })}>
                <option value="">All subjects</option>{subjects.data?.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
              </select></div>
            <div className="field"><label>Online or in person</label>
              <select value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })}>
                <option value="">Either</option><option value="online">Online</option><option value="offline">In person</option>
              </select></div>
            <div className="field"><label>Highest fee per hour (₹)</label><input type="number" min="0" value={f.maxFee} onChange={(e) => setF({ ...f, maxFee: e.target.value })} placeholder="Any" /></div>
            <button className="btn btn-ghost btn-sm" onClick={() => setF({ q: '', subject: '', mode: '', maxFee: '' })}>Clear</button>
          </aside>
          <div>
            {tutors.isLoading ? <Loading /> : tutors.isError ? <ErrorBox retry={() => tutors.refetch()} /> : tutors.data?.length
              ? <div className="grid-2">{tutors.data.map((t) => <TutorCard key={t.id} tutor={t} />)}</div>
              : <Empty title="No tutors found" body="Try a different subject or clear the filters." />}
          </div>
        </div>
      </div>
    </Shell>
  );
}

function ClassRequestForm({ tutor, isDemo, onDone }: { tutor: any; isDemo: boolean; onDone: () => void }) {
  const [subject, setSubject] = useState(tutor.subjects?.[0] ?? '');
  const [time, setTime] = useState('');
  const [note, setNote] = useState('');
  const send = useAction((vars: any) => apiFetch('/classes', { method: 'POST', body: JSON.stringify(vars) }), [keys.classes, keys.summary]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    send.mutate({ tutorId: tutor.id, subject, preferredTime: time, note, isDemo }, { onSuccess: onDone });
  };
  return (
    <form className="stack-sm" onSubmit={submit}>
      <div className="field"><label>Subject</label>
        {tutor.subjects?.length
          ? <select value={subject} onChange={(e) => setSubject(e.target.value)}>{tutor.subjects.map((s: string) => <option key={s}>{s}</option>)}</select>
          : <input required value={subject} onChange={(e) => setSubject(e.target.value)} />}
      </div>
      <div className="field"><label>When would you like to start?</label><input value={time} onChange={(e) => setTime(e.target.value)} placeholder="e.g. Weekdays after 5 pm" /></div>
      <div className="field"><label>Note for the tutor <span className="optional-tag">optional</span></label><textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} /></div>
      {send.isError && <Alert kind="error">{(send.error as Error).message}</Alert>}
      <button className="btn btn-primary btn-block" disabled={send.isPending || !subject}>{send.isPending ? 'Sending…' : isDemo ? 'Request free demo' : 'Send class request'}</button>
    </form>
  );
}

function MessageForm({ tutorId, onDone }: { tutorId: string; onDone: () => void }) {
  const [body, setBody] = useState('');
  const send = useAction((vars: any) => apiFetch('/messages', { method: 'POST', body: JSON.stringify(vars) }), [keys.messages, keys.summary]);
  return (
    <form className="stack-sm" onSubmit={(e) => { e.preventDefault(); send.mutate({ tutorId, body }, { onSuccess: onDone }); }}>
      <div className="field"><label>Your message</label><textarea required value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} placeholder="Hello! I would like to learn…" /></div>
      {send.isError && <Alert kind="error">{(send.error as Error).message}</Alert>}
      <button className="btn btn-primary btn-block" disabled={send.isPending || !body.trim()}>{send.isPending ? 'Sending…' : 'Send message'}</button>
    </form>
  );
}

export function TutorProfilePage({ id }: { id: string }) {
  const q = useGetTutor(id, { query: { queryKey: getGetTutorQueryKey(id) } });
  const feedback = useQuery<any[]>({ queryKey: ['tutor-feedback', id], queryFn: () => apiFetch(`/tutors/${id}/feedback`), retry: false });
  const { isSignedIn } = useAuth();
  const me = useGetAccountProfile({ query: { queryKey: getGetAccountProfileQueryKey(), retry: false, enabled: Boolean(isSignedIn) } });
  const [panel, setPanel] = useState<'class' | 'demo' | 'message' | null>(null);
  const [sent, setSent] = useState('');
  if (q.isLoading) return <Shell><div className="page-wrap page"><Loading /></div></Shell>;
  if (q.isError || !q.data) return <Shell><div className="page-wrap page"><ErrorBox message="This tutor profile is not available." retry={() => q.refetch()} /></div></Shell>;
  const t: any = q.data;
  const canRequest = me.data && ['student', 'parent'].includes(me.data.role);
  const done = (msg: string) => { setSent(msg); setPanel(null); };
  const list = (title: string, items?: string[]) => items?.length ? <div className="card section-block"><h2>{title}</h2><ul className="bullets">{items.map((x) => <li key={x}>{x}</li>)}</ul></div> : null;

  return (
    <Shell>
      <div className="page-wrap page">
        <Link href="/tutors" className="back-link">← All tutors</Link>
        <div className="detail-layout">
          <div className="stack">
            <div className="card card-pad row" style={{ flexWrap: 'nowrap' }}>
              <Avatar name={t.displayName} photo={t.photoUrl} large />
              <div className="grow">
                <h1 className="page-title" style={{ fontSize: 28 }}>{t.displayName}</h1>
                <div className="meta-line" style={{ marginTop: 6 }}>
                  {(t.city || t.state) && <span><MapPin size={14} />{[t.city, t.state].filter(Boolean).join(', ')}</span>}
                  <span><Video size={14} />{(t.teachingModes ?? []).map((m: string) => (m === 'online' ? 'Online' : 'In person')).join(' & ')}</span>
                  {t.verificationStatus === 'verified' && <span style={{ color: '#12935b' }}><ShieldCheck size={14} />Verified</span>}
                </div>
              </div>
            </div>
            <div className="card section-block"><h2>Tutor ratings & reviews</h2>
              <p><strong><Star size={16} style={{ display: 'inline', verticalAlign: '-2px' }} /> {Number(t.rating ?? 0).toFixed(1)} / 5</strong> <span className="muted small">· {t.reviewCount ?? 0} verified reviews</span></p>
              {feedback.isLoading ? <p className="muted small">Loading reviews…</p> : feedback.isError ? <p className="muted small">Reviews are temporarily unavailable.</p> : feedback.data?.length ? <div className="stack">{feedback.data.map(row => <div key={row.id} className="card" style={{ padding: 12 }}>
                <div className="row-between"><strong>{Number(row.average).toFixed(1)} / 5 ★</strong><span className="muted small">{new Date(row.createdAt).toLocaleDateString('en-IN')}</span></div>
                <div className="muted small">{Object.entries(row.scores ?? {}).map(([key, value]) => `${key}: ${value}/5`).join(' · ')}</div>
                {row.review && <p>{row.review}</p>}
              </div>)}</div> : <p className="muted small">No reviews yet. Verified reviews will appear here after completed classes.</p>}
            </div>
            {t.subjects?.length > 0 && <div className="card section-block"><h2>Subjects</h2><div className="chips">{t.subjects.map((s: string) => <span className="chip" key={s}>{s}</span>)}</div></div>}
            {list('Qualifications', t.qualifications?.length ? t.qualifications : t.education ? [t.education] : [])}
            {list('Experience', t.experienceNotes)}
            {list('Other details', t.skills)}
            {t.languages?.length > 0 && <div className="card section-block"><h2>Languages</h2><p className="muted"><Languages size={15} style={{ display: 'inline', verticalAlign: '-2px' }} /> {t.languages.join(', ')}</p></div>}
          </div>

          <aside className="card side-card">
            <div><div className="fee"><IndianRupee size={22} style={{ display: 'inline', verticalAlign: '-2px' }} />{t.hourlyFee}</div><span className="muted small">per hour</span></div>
            {sent && <Alert kind="ok">{sent}</Alert>}
            <Show3 signedIn={Boolean(isSignedIn)} me={me} canRequest={Boolean(canRequest)}>
              {panel === null ? (
                <div className="stack-sm">
                  <button className="btn btn-primary btn-block" onClick={() => setPanel('class')}><CalendarPlus size={18} />Request a class</button>
                  {t.demoAvailable && <button className="btn btn-soft btn-block" onClick={() => setPanel('demo')}><GraduationCap size={18} />Free demo class</button>}
                  <button className="btn btn-ghost btn-block" onClick={() => setPanel('message')}><MessageCircle size={18} />Send a message</button>
                </div>
              ) : (
                <div className="stack-sm">
                  <button className="back-link" style={{ background: 'none', border: 0, textAlign: 'left', padding: 0 }} onClick={() => setPanel(null)}>← Back</button>
                  {panel === 'message'
                    ? <MessageForm tutorId={t.id} onDone={() => done('Message sent. You will see replies in your Profile.')} />
                    : <ClassRequestForm tutor={t} isDemo={panel === 'demo'} onDone={() => done('Request sent. The tutor was notified and will reply soon.')} />}
                </div>
              )}
            </Show3>
            <p className="muted small"><Clock3 size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> Replies and class updates appear in your Profile and as notifications.</p>
          </aside>
        </div>
      </div>
    </Shell>
  );
}

/** Shows the right call-to-action depending on who is looking at the tutor. */
function Show3({ signedIn, me, canRequest, children }: { signedIn: boolean; me: any; canRequest: boolean; children: ReactNode }) {
  if (!signedIn) return <div className="stack-sm"><Link href="/sign-in" className="btn btn-primary btn-block">Log in to request a class</Link><Link href="/sign-up?role=student" className="btn btn-ghost btn-block">Create a free account</Link></div>;
  if (me.isLoading) return <Loading count={1} />;
  if (!me.data) return <Link href="/profile" className="btn btn-primary btn-block">Set up your profile first</Link>;
  if (!canRequest) return <Alert kind="info">Class requests are made by students and parents.</Alert>;
  return <>{children}</>;
}
