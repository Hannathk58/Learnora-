import { type FormEvent, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useAuth } from '@clerk/react';
import { ArrowRight, BriefcaseBusiness, GraduationCap, HeartHandshake, MapPin, Search } from 'lucide-react';
import { useGetMarketplaceHome } from '@workspace/api-client-react';
import { CertBanner, ContactSection, Empty, ErrorBox, Loading, Shell } from '@/components/kit';
import { TutorCard } from '@/pages/tutors';

function QuickSearch({ subjects }: { subjects: { id: string; name: string }[] }) {
  const [, go] = useLocation();
  const [f, setF] = useState({ subject: '', q: '', mode: '' });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const p = new URLSearchParams();
    if (f.subject) p.set('subject', f.subject);
    if (f.q.trim()) p.set('q', f.q.trim());
    if (f.mode) p.set('mode', f.mode);
    go(`/tutors${p.size ? `?${p}` : ''}`);
  };
  return (
    <form className="card hero-card quick-search" onSubmit={submit}>
      <h2>Find your tutor</h2>
      <div className="field"><label>Subject</label>
        <select value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })}>
          <option value="">Any subject</option>{subjects.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
        </select></div>
      <div className="field"><label>City or state</label><input value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Optional for online classes" /></div>
      <div className="field"><label>Online or at home</label>
        <select value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })}>
          <option value="">Either</option><option value="online">Online</option><option value="offline">In person</option>
        </select></div>
      <button className="btn btn-primary btn-block" type="submit"><Search size={18} />Search tutors</button>
    </form>
  );
}

export default function HomePage() {
  const home = useGetMarketplaceHome();
  const { isSignedIn } = useAuth();
  const subjects = home.data?.subjects ?? [];
  const tutors = home.data?.tutors ?? [];
  return (
    <Shell>
      <section className="hero">
        <div className="page-wrap hero-inner">
          <div>
            <span className="eyebrow">Learn. Teach. Grow.</span>
            <h1>The simple way to find <em>the right tutor.</em></h1>
            <p className="hero-text">Class Avenue connects students and parents with caring tutors across India. Search, send a class request, and start learning.</p>
            <div className="hero-cta">
              <Link href="/tutors" className="btn btn-primary">I need a tutor <ArrowRight size={18} /></Link>
              <Link href="/requirements" className="btn btn-ghost">I want to teach</Link>
            </div>
            <p className="muted small" style={{ marginTop: 16 }}><MapPin size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> {home.data?.tutorCount ?? '—'} tutors on Class Avenue</p>
          </div>
          <QuickSearch subjects={subjects} />
        </div>
      </section>

      <section className="section page-wrap">
        <div className="section-head"><div><span className="eyebrow">Get started</span><h2>Join as…</h2></div></div>
        <div className="grid-3">
          <Link href="/sign-up?role=student" className="card card-link role-card"><span className="role-icon"><GraduationCap size={24} /></span><span><strong>Student</strong><span className="muted">Find a tutor and learn at your pace.</span></span></Link>
          <Link href="/sign-up?role=tutor" className="card card-link role-card"><span className="role-icon"><BriefcaseBusiness size={24} /></span><span><strong>Tutor</strong><span className="muted">Share your skills. Applying is free.</span></span></Link>
          <Link href="/sign-up?role=parent" className="card card-link role-card"><span className="role-icon"><HeartHandshake size={24} /></span><span><strong>Parent / Guardian</strong><span className="muted">Find learning support for your child.</span></span></Link>
        </div>
      </section>

      <section className="page-wrap"><CertBanner signedIn={Boolean(isSignedIn)} /></section>

      <section className="section page-wrap">
        <div className="section-head"><div><span className="eyebrow">Easy as 1-2-3</span><h2>How Class Avenue works</h2></div></div>
        <div className="grid-3">
          {[['Create your free profile', 'Sign up as a student, parent or tutor. It takes about a minute.'],
            ['Find a match', 'Search tutors by subject and place, or post what you need and let tutors apply.'],
            ['Request a class', 'Send a class or free demo request. You will be notified as soon as the tutor replies.']].map(([t, b], i) => (
            <div className="card step" key={t}><div className="step-num">{i + 1}</div><h3>{t}</h3><p className="muted" style={{ marginTop: 6 }}>{b}</p></div>
          ))}
        </div>
      </section>

      {subjects.length > 0 && (
        <section className="section page-wrap" style={{ paddingTop: 0 }}>
          <div className="section-head"><div><span className="eyebrow">Popular subjects</span><h2>What do you want to learn?</h2></div></div>
          <div className="chips">{subjects.slice(0, 12).map((s) => <Link key={s.id} href={`/tutors?subject=${encodeURIComponent(s.name)}`} className="chip subject-chip">{s.name} <small>· {s.tutorCount}</small></Link>)}</div>
        </section>
      )}

      <section className="section page-wrap" style={{ paddingTop: 0 }}>
        <div className="section-head"><div><span className="eyebrow">Meet our tutors</span><h2>Tutors you can trust</h2></div><Link href="/tutors" className="btn btn-soft btn-sm">See all tutors</Link></div>
        {home.isLoading ? <Loading count={1} /> : home.isError ? <ErrorBox retry={() => home.refetch()} /> : tutors.length
          ? <div className="grid-3">{tutors.slice(0, 3).map((t) => <TutorCard key={t.id} tutor={t} />)}</div>
          : <Empty title="Tutors are joining soon" body="Check back in a little while." cta="Browse tutors" href="/tutors" />}
      </section>

      <ContactSection />
    </Shell>
  );
}
