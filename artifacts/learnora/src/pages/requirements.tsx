import { type FormEvent, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useAuth } from '@clerk/react';
import { Check, Clock3, FilePlus2, IndianRupee, MapPin, Users, Video } from 'lucide-react';
import {
  getGetAccountProfileQueryKey, getGetRequirementQueryKey, getListMyApplicationsQueryKey, getListRequirementApplicationsQueryKey,
  getListRequirementsQueryKey, useApplyToRequirement, useCreateRequirement, useGetAccountProfile, useGetRequirement,
  useListRequirementApplications, useListRequirements, useListSubjects, useUpdateApplicationStatus,
} from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, AuthGate, Avatar, CertBanner, Empty, ErrorBox, Loading, PageHead, Pill, Shell } from '@/components/kit';
import { LEVELS, fmtDate } from '@/lib/site';

const modeText = (m: string) => (m === 'either' ? 'Online or in person' : m === 'online' ? 'Online' : 'In person');

function RequirementCard({ req }: { req: any }) {
  return (
    <Link href={`/requirements/${req.id}`} className="card card-link card-pad stack-sm">
      <div className="row-between"><h3 style={{ fontSize: 18 }}>{req.subjects.join(' + ')}</h3><span className="pill pill-blue"><Users size={12} style={{ marginRight: 4 }} />{req.applicantCount} applied</span></div>
      <p className="muted">{req.details || 'A learner is looking for a tutor.'}</p>
      <div className="meta-line">
        <span>{req.level}</span>
        {(req.city || req.state) && <span><MapPin size={14} />{[req.city, req.state].filter(Boolean).join(', ')}</span>}
        <span><Video size={14} />{modeText(req.teachingMode)}</span>
        {req.budgetMax != null && <span><IndianRupee size={14} />up to ₹{req.budgetMax}/hr</span>}
      </div>
      <span className="muted small">Posted by {req.studentDisplayName} · {fmtDate(req.createdAt)}</span>
    </Link>
  );
}

export function RequirementsPage() {
  const { isSignedIn } = useAuth();
  const me = useGetAccountProfile({ query: { queryKey: getGetAccountProfileQueryKey(), retry: false, enabled: Boolean(isSignedIn) } });
  const subjects = useListSubjects();
  const [f, setF] = useState({ subject: '', city: '', mode: '' });
  const params = Object.fromEntries(Object.entries(f).filter(([, v]) => v)) as any;
  const list = useListRequirements(params);
  const isTutor = me.data?.role === 'tutor';
  return (
    <Shell>
      <div className="page-wrap page">
        <div className="requirements-page-head">
          <PageHead title="Find students" sub="Students and parents who are looking for a tutor. Applying is free."
            action={!isTutor && <Link href="/requirements/new" className="btn btn-primary requirement-post-btn"><FilePlus2 size={18} />Post what you need</Link>} />
        </div>
        {(!isSignedIn || isTutor) && <div style={{ marginBottom: 22 }}><CertBanner signedIn={Boolean(isSignedIn)} hours={undefined} /></div>}
        <div className="filter-row">
          <select className="input" value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })}><option value="">All subjects</option>{subjects.data?.map((s) => <option key={s.id}>{s.name}</option>)}</select>
          <input className="input" placeholder="City" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} />
          <select className="input" value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })}><option value="">Online or in person</option><option value="online">Online</option><option value="offline">In person</option></select>
        </div>
        {list.isLoading ? <Loading /> : list.isError ? <ErrorBox retry={() => list.refetch()} /> : list.data?.length
          ? <div className="grid-2">{list.data.map((r) => <RequirementCard key={r.id} req={r} />)}</div>
          : <Empty title="No requests here yet" body="Try changing the filters, or check back soon." />}
      </div>
    </Shell>
  );
}

export function ApplicationRow({ app, ownerView = false }: { app: any; ownerView?: boolean }) {
  const qc = useQueryClient();
  const update = useUpdateApplicationStatus();
  const set = (status: 'shortlisted' | 'selected' | 'declined') =>
    update.mutate({ id: app.id, data: { status } }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListMyApplicationsQueryKey() });
        qc.invalidateQueries({ queryKey: getListRequirementApplicationsQueryKey(app.requirementId) });
      },
    });
  return (
    <div className="card item">
      <Avatar name={ownerView ? app.tutorName : app.requirementTitle} photo={ownerView ? app.tutorPhotoUrl : null} />
      <div className="item-body">
        <div className="row-between"><h3>{ownerView ? app.tutorName : app.requirementTitle}</h3><Pill status={app.status} /></div>
        <p className="muted small">{ownerView ? `${app.tutorEducation || 'Tutor'} · asks ₹${app.proposedHourlyFee}/hr` : `You asked ₹${app.proposedHourlyFee}/hr`}</p>
        <p>{app.message || 'No message.'}</p>
        {ownerView && (
          <div className="item-actions">
            <button className="btn btn-soft btn-sm" disabled={update.isPending} onClick={() => set('shortlisted')}>Shortlist</button>
            <button className="btn btn-green btn-sm" disabled={update.isPending} onClick={() => set('selected')}>Select</button>
            <button className="btn btn-danger btn-sm" disabled={update.isPending} onClick={() => set('declined')}>Decline</button>
          </div>
        )}
      </div>
    </div>
  );
}

export function RequirementDetail({ id }: { id: string }) {
  const qc = useQueryClient();
  const { isSignedIn } = useAuth();
  const me = useGetAccountProfile({ query: { queryKey: getGetAccountProfileQueryKey(), retry: false, enabled: Boolean(isSignedIn) } });
  const req = useGetRequirement(id, { query: { queryKey: getGetRequirementQueryKey(id) } });
  const isOwnerRole = me.data && ['student', 'parent'].includes(me.data.role);
  const apps = useListRequirementApplications(id, { query: { queryKey: getListRequirementApplicationsQueryKey(id), enabled: Boolean(isOwnerRole), retry: false } });
  const apply = useApplyToRequirement();
  const [open, setOpen] = useState(false);
  const [fee, setFee] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  if (req.isLoading) return <Shell><div className="page-wrap page"><Loading /></div></Shell>;
  if (req.isError || !req.data) return <Shell><div className="page-wrap page"><ErrorBox message="This request is not available." retry={() => req.refetch()} /></div></Shell>;
  const r = req.data;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    apply.mutate({ id, data: { proposedHourlyFee: Number(fee), message } }, {
      onSuccess: () => { setSent(true); setOpen(false); qc.invalidateQueries({ queryKey: getListMyApplicationsQueryKey() }); qc.invalidateQueries({ queryKey: getGetRequirementQueryKey(id) }); },
    });
  };
  return (
    <Shell>
      <div className="page-wrap page">
        <Link href="/requirements" className="back-link">← All requests</Link>
        <div className="detail-layout">
          <div className="stack">
            <div className="card card-pad stack-sm">
              <span className="eyebrow">{r.level} · posted {fmtDate(r.createdAt)}</span>
              <h1 className="page-title" style={{ fontSize: 28 }}>{r.subjects.join(' + ')} tutor wanted</h1>
              <p>{r.details || 'A learner is looking for a supportive tutor.'}</p>
              <div className="meta-line">
                <span>Posted by: <strong>{r.studentDisplayName}</strong></span>
                <span><MapPin size={14} />{[r.city, r.state].filter(Boolean).join(', ') || 'Any location'}</span>
                <span><Video size={14} />{modeText(r.teachingMode)}</span>
                <span><Clock3 size={14} />{r.durationMinutes} min classes</span>
              </div>
              <div className="stack-sm" style={{ marginTop: 12 }}>
                <h3 style={{ fontSize: 16 }}>Student's posted details</h3>
                <p><strong>Subject(s):</strong> {r.subjects.join(', ')}</p>
                <p><strong>Class / level:</strong> {r.level}</p>
                <p><strong>Budget:</strong> {r.budgetMin != null ? `₹${r.budgetMin}` : 'Not specified'} – {r.budgetMax != null ? `₹${r.budgetMax}` : 'Flexible'} per hour</p>
                <p><strong>Preferred tutor gender:</strong> {r.preferredGender === 'any' ? 'No preference' : r.preferredGender}</p>
                {r.qualification && <p><strong>Required qualification:</strong> {r.qualification}</p>}
                {r.languages?.length > 0 && <p><strong>Preferred language(s):</strong> {r.languages.join(', ')}</p>}
                {r.schedule.length > 0 && <p><strong>Preferred time:</strong> {r.schedule.join(' · ')}</p>}
                <p><strong>Class mode:</strong> {modeText(r.teachingMode)}</p>
                {r.details && <p><strong>Additional details:</strong> {r.details}</p>}
              </div>
            </div>
            {isOwnerRole && (
              <div className="stack-sm">
                <h2 style={{ fontSize: 20 }}>Tutors who applied</h2>
                {apps.isLoading ? <Loading count={1} /> : apps.isError ? <Alert kind="info">Only the person who posted this request can see the applicants.</Alert>
                  : apps.data?.length ? apps.data.map((a) => <ApplicationRow key={a.id} app={a} ownerView />) : <Empty title="No applications yet" body="Tutors who apply will show up here." />}
              </div>
            )}
          </div>
          <aside className="card side-card">
            <h2 style={{ fontSize: 20 }}>Interested in teaching?</h2>
            <p className="muted">Applying is free. Budget: {r.budgetMin != null ? `₹${r.budgetMin}` : 'flexible'} – {r.budgetMax != null ? `₹${r.budgetMax}` : 'open'} per hour.</p>
            {!isSignedIn ? <Link href="/sign-in" className="btn btn-primary btn-block">Log in to apply</Link>
              : me.data?.role !== 'tutor' ? <Alert kind="info">Only tutors can apply.</Alert>
              : (
                <>
                  {sent && <Alert kind="ok"><Check size={16} />Application sent.</Alert>}
                  {!open ? <button className="btn btn-primary btn-block" onClick={() => setOpen(true)}>Apply for free</button> : (
                    <form className="stack-sm" onSubmit={submit}>
                      <div className="field"><label>Your fee per hour (₹)</label><input required type="number" min="0" value={fee} onChange={(e) => setFee(e.target.value)} /></div>
                      <div className="field"><label>Short note</label><textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1500} placeholder="How can you help this student?" /></div>
                      {apply.isError && <Alert kind="error">Could not send. You may have already applied.</Alert>}
                      <button className="btn btn-primary btn-block" disabled={apply.isPending}>{apply.isPending ? 'Sending…' : 'Send application'}</button>
                    </form>
                  )}
                </>
              )}
          </aside>
        </div>
      </div>
    </Shell>
  );
}

export function NewRequirementPage() {
  const [, go] = useLocation();
  const qc = useQueryClient();
  const { isSignedIn } = useAuth();
  const me = useGetAccountProfile({ query: { queryKey: getGetAccountProfileQueryKey(), retry: false, enabled: Boolean(isSignedIn) } });
  const create = useCreateRequirement();
  const [f, setF] = useState({ subjects: '', level: 'Secondary school', mode: 'either', budgetMax: '', city: '', state: '', schedule: '', details: '' });
  const list = (v: string) => v.split(',').map((s) => s.trim()).filter(Boolean);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate({
      data: {
        subjects: list(f.subjects), level: f.level, budgetMax: f.budgetMax ? Number(f.budgetMax) : undefined, preferredGender: 'any',
        state: f.state || undefined, city: f.city || undefined, languages: [], schedule: list(f.schedule).length ? list(f.schedule) : ['Flexible'], durationMinutes: 60,
        teachingMode: f.mode as 'online' | 'offline' | 'either', details: f.details,
      },
    }, { onSuccess: () => { qc.invalidateQueries({ queryKey: getListRequirementsQueryKey() }); go('/requirements'); } });
  };
  return (
    <Shell>
      <div className="page-wrap page page-narrow">
        <PageHead title="What do you need?" sub="Tell tutors what you are looking for. They will apply to you." />
        <AuthGate>
          {me.data && me.data.role === 'tutor' ? <Alert kind="info">Tutors cannot post requirements. Browse students instead.</Alert>
            : !me.data && !me.isLoading ? <Empty title="Set up your profile first" cta="Create profile" href="/profile" />
            : (
              <form className="card form-card" onSubmit={submit}>
                <div className="field"><label>Subjects</label><input required value={f.subjects} onChange={(e) => setF({ ...f, subjects: e.target.value })} placeholder="Maths, Science" /><small>Separate with commas.</small></div>
                <div className="field-row">
                  <div className="field"><label>Class / level</label><select value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></div>
                  <div className="field"><label>Online or in person</label><select value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })}><option value="either">Either</option><option value="online">Online</option><option value="offline">In person</option></select></div>
                </div>
                <div className="field-row">
                  <div className="field"><label>City <span className="optional-tag">optional</span></label><input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></div>
                  <div className="field"><label>State <span className="optional-tag">optional</span></label><input value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} /></div>
                </div>
                <div className="field-row">
                  <div className="field"><label>Highest fee per hour (₹) <span className="optional-tag">optional</span></label><input type="number" min="0" value={f.budgetMax} onChange={(e) => setF({ ...f, budgetMax: e.target.value })} /></div>
                  <div className="field"><label>Best time <span className="optional-tag">optional</span></label><input value={f.schedule} onChange={(e) => setF({ ...f, schedule: e.target.value })} placeholder="Weekday evenings" /></div>
                </div>
                <div className="field"><label>Anything else? <span className="optional-tag">optional</span></label><textarea value={f.details} onChange={(e) => setF({ ...f, details: e.target.value })} maxLength={1500} /></div>
                {create.isError && <Alert kind="error">Could not post. Please check the details and try again.</Alert>}
                <button className="btn btn-primary" disabled={create.isPending}>{create.isPending ? 'Posting…' : 'Post requirement'}</button>
              </form>
            )}
        </AuthGate>
      </div>
    </Shell>
  );
}
