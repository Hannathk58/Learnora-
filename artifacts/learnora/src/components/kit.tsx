import React, { type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FaInstagram, FaWhatsapp } from 'react-icons/fa';
import { Link, useLocation } from 'wouter';
import { Show, useAuth, useClerk } from '@clerk/react';
import {
  Award, BookOpen, CircleHelp, Home as HomeIcon, Mail, Phone, Plus,
  Search, Settings as SettingsIcon, ShieldCheck, UserRound, Users, X,
} from 'lucide-react';
import { getGetAccountProfileQueryKey, useGetAccountProfile } from '@workspace/api-client-react';
import { useIsAdmin, useSummary } from '@/lib/api';
import { SITE, basePath } from '@/lib/site';
import { apiFetch } from '@/lib/api';

/* ---------- Small building blocks ---------- */
export function Avatar({ name, photo, large = false }: { name: string; photo?: string | null; large?: boolean }) {
  const initials = (name || '?').split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  return photo
    ? <img className={`avatar ${large ? 'avatar-lg' : ''}`} src={photo} alt={name} />
    : <span className={`avatar ${large ? 'avatar-lg' : ''}`}>{initials}</span>;
}

export function Loading({ count = 3 }: { count?: number }) {
  return <div className="stack" aria-label="Loading">{Array.from({ length: count }, (_, i) => <div key={i} className="skeleton" />)}</div>;
}

export function ErrorBox({ message = 'We could not load this just now.', retry }: { message?: string; retry?: () => void }) {
  return <div className="card state-box"><CircleHelp size={26} /><h3>Something went wrong</h3><p>{message}</p>{retry && <button className="btn btn-ghost" onClick={retry}>Try again</button>}</div>;
}

export function Empty({ title, body, cta, href }: { title: string; body?: string; cta?: string; href?: string }) {
  return <div className="card state-box"><BookOpen size={26} /><h3>{title}</h3>{body && <p>{body}</p>}{cta && href && <Link href={href} className="btn btn-primary">{cta}</Link>}</div>;
}

export function Alert({ kind = 'info', children }: { kind?: 'ok' | 'error' | 'info'; children: ReactNode }) {
  return <div className={`alert alert-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</div>;
}

export function PageHead({ title, sub, action }: { title: ReactNode; sub?: string; action?: ReactNode }) {
  return <div className="page-head row-between"><div><h1 className="page-title">{title}</h1>{sub && <p className="page-sub">{sub}</p>}</div>{action}</div>;
}

export function Pill({ status }: { status: string }) {
  const good = ['confirmed', 'completed', 'selected', 'resolved', 'paid_out', 'received', 'verified', 'approved'];
  const warn = ['requested', 'applied', 'pending', 'shortlisted', 'open'];
  const bad = ['declined', 'cancelled'];
  const cls = good.includes(status) ? 'pill-green' : warn.includes(status) ? 'pill-amber' : bad.includes(status) ? 'pill-red' : '';
  return <span className={`pill ${cls}`}>{status.replaceAll('_', ' ')}</span>;
}

/** A list of text boxes with a "+ Add another" button. */
export function ListEditor({ values, onChange, placeholder, addLabel = 'Add another' }: {
  values: string[]; onChange: (next: string[]) => void; placeholder?: string; addLabel?: string;
}) {
  const rows = values.length ? values : [''];
  const set = (i: number, v: string) => onChange(rows.map((r, idx) => (idx === i ? v : r)));
  const remove = (i: number) => onChange(rows.length > 1 ? rows.filter((_, idx) => idx !== i) : ['']);
  return (
    <div className="list-editor">
      {rows.map((value, i) => (
        <div className="list-row" key={i}>
          <input className="input" value={value} placeholder={placeholder} onChange={(e) => set(i, e.target.value)} />
          {(rows.length > 1 || value) && <button type="button" className="icon-btn" aria-label="Remove" onClick={() => remove(i)}><X size={18} /></button>}
        </div>
      ))}
      <div><button type="button" className="btn btn-soft btn-sm" onClick={() => onChange([...rows, ''])}><Plus size={15} />{addLabel}</button></div>
    </div>
  );
}

export function AuthGate({ children }: { children: ReactNode }) {
  return (
    <>
      <Show when="signed-in">{children}</Show>
      <Show when="signed-out">
        <div className="card state-box">
          <UserRound size={28} /><h3>Please log in to continue</h3>
          <p>Log in, or create a free account in a minute.</p>
          <div className="row"><Link href="/sign-in" className="btn btn-primary">Log in</Link><Link href="/sign-up?role=student" className="btn btn-ghost">Join Class Avenue</Link></div>
        </div>
      </Show>
    </>
  );
}

/* ---------- Experience certificate banner (shown where tutors will see it) ---------- */
export function CertBanner({ hours, signedIn = false }: { hours?: number; signedIn?: boolean }) {
  const pct = Math.min(100, Math.round(((hours ?? 0) / SITE.certificateHours) * 100));
  return (
    <div className="cert-banner" data-testid="banner-certificate">
      <div className="cert-seal"><Award size={36} /></div>
      <div className="grow" style={{ position: 'relative', zIndex: 1 }}>
        <h3>Teach with us. Earn your Experience Certificate.</h3>
        <p>Complete {SITE.certificateHours} verified teaching hours on Class Avenue. Your certificate will be issued after admin approval.</p>
        {hours !== undefined && (
          <>
            <div className="progress" aria-label="Certificate progress"><div className="progress-bar" style={{ width: `${pct}%` }} /></div>
            <p className="small" style={{ marginTop: 6 }}>{Math.round(hours * 10) / 10} of {SITE.certificateHours} hours done</p>
          </>
        )}
      </div>
      <Link href={signedIn ? '/requirements' : '/sign-up?role=tutor'} className="btn" style={{ position: 'relative', zIndex: 1 }}>
        {signedIn ? 'Find students' : 'Join as a Tutor'}
      </Link>
    </div>
  );
}

/* ---------- Contact us ---------- */
export function ContactSection() {
  const q = useQuery<{ phone: string; email: string; whatsapp: string; instagram: string }>({
    queryKey: ['public-contact-details'],
    queryFn: () => apiFetch('/contact-details'),
    staleTime: 60000,
  });
  const details = q.data ?? {
    phone: SITE.phone,
    email: 'classavenue.support2026@gmail.com',
    whatsapp: '',
    instagram: 'classavenue.official.in',
  };
  const items = [
    { cls: '', Icon: Phone, label: 'Call us', value: details.phone || 'Not added yet', href: details.phone ? `tel:${details.phone.replace(/[^+\d]/g, '')}` : '#' },
    { cls: '', Icon: Mail, label: 'Email us', value: details.email, href: `mailto:${details.email}` },
    { cls: 'wa', Icon: FaWhatsapp, label: 'WhatsApp (direct chat)', value: details.whatsapp ? 'Message us on WhatsApp' : 'Not added yet', href: details.whatsapp ? `https://wa.me/${details.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent('Hi Class Avenue, I need some help.')}` : '#' },
    { cls: 'ig', Icon: FaInstagram, label: 'Instagram', value: `@${details.instagram.replace(/^@/, '')}`, href: `https://instagram.com/${details.instagram.replace(/^@/, '')}` },
  ];
  return (
    <section className="contact-section" id="contact">
      <div className="page-wrap">
        <div className="section-head"><div><span className="eyebrow">We are here to help</span><h2>Contact us</h2></div></div>
        <div className="grid-4">
          {items.map(({ cls, Icon, label, value, href }) => (
            <a key={label} href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className={`card card-link contact-card ${cls}`}>
              <span className="contact-icon"><Icon size={22} /></span>
              <span><strong>{label}</strong><span className="muted">{value}</span></span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}


/* ---------- Install Class Avenue on a phone ---------- */
type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
export function InstallClass Avenue() {
  const [installPrompt, setInstallPrompt] = React.useState<InstallPromptEvent | null>(null);
  const [message, setMessage] = React.useState('');
  React.useEffect(() => {
    const handler = (event: Event) => { event.preventDefault(); setInstallPrompt(event as InstallPromptEvent); };
    window.addEventListener('beforeinstallprompt', handler);
    const installed = () => { setInstallPrompt(null); setMessage('Class Avenue is installed on this device.'); };
    window.addEventListener('appinstalled', installed);
    return () => { window.removeEventListener('beforeinstallprompt', handler); window.removeEventListener('appinstalled', installed); };
  }, []);
  const install = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallPrompt(null);
      setMessage(choice.outcome === 'accepted' ? 'Class Avenue installation started.' : 'You can install Class Avenue later from your browser menu.');
      return;
    }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    setMessage(ios ? 'On iPhone: open this page in Safari, tap Share, then Add to Home Screen.' : 'Open your browser menu and choose Install app or Add to Home Screen.');
  };
  return <div className="install-classavenue"><button type="button" className="btn btn-soft btn-sm" onClick={install}>Install Class Avenue</button>{message && <span className="muted small" role="status">{message}</span>}</div>;
}

/* ---------- Page frame: top bar, mobile bottom bar, footer ---------- */
function Brand({ light = false }: { light?: boolean }) {
  return <Link href="/" className="brand" aria-label="Class Avenue home" style={light ? { color: '#fff' } : undefined}><span className="brand-mark"><BookOpen size={19} /></span><span>classavenue<b>.</b></span></Link>;
}

function PublicPolicies() {
  const policy = useQuery<{ published: boolean; content: string }>({
    queryKey: ['public-policies'], queryFn: () => apiFetch('/public/policies'), retry: false,
  });
  if (!policy.data?.published || !policy.data.content?.trim()) return null;
  return <a href="#classavenue-policies">Policies</a>;
}

export function Shell({ children }: { children: ReactNode }) {
  const policy = useQuery<{ published: boolean; content: string }>({
    queryKey: ['public-policies'], queryFn: () => apiFetch('/public/policies'), retry: false,
  });

  const [loc] = useLocation();
  const { isSignedIn } = useAuth();
  const { signOut } = useClerk();
  const signed = Boolean(isSignedIn);
  const summary = useSummary(signed);
  const isAdmin = useIsAdmin(signed);
  const profile = useGetAccountProfile({ query: { queryKey: getGetAccountProfileQueryKey(), retry: false, enabled: signed } });
  const unread = summary.data?.unreadNotifications ?? 0;
  const active = (href: string) => (href === '/' ? loc === '/' : loc.startsWith(href));
  const links = [
    { href: '/', label: 'Home', Icon: HomeIcon },
    { href: '/tutors', label: 'Find Tutors', Icon: Search },
    { href: '/requirements', label: 'Find Students', Icon: Users },
    { href: '/guide', label: 'How it works', Icon: CircleHelp },
    { href: '/contact', label: 'Contact', Icon: Phone },
  ];
  return (
    <>
      <header className="topbar">
        <div className="page-wrap topbar-inner">
          <Brand />
          <nav className="navlinks">
            {links.map(({ href, label, Icon }) => <Link key={href} href={href} className={`navlink ${active(href) ? 'active' : ''}`}><Icon size={16} />{label}</Link>)}
          </nav>
          <div className="nav-right">
            <InstallClass Avenue />
            {isAdmin && <Link href="/admin" className="navlink navlink-admin" data-testid="link-admin"><ShieldCheck size={16} />Admin</Link>}
            {signed ? (
              <>
                <Link href="/profile" className="btn btn-primary btn-sm" data-testid="link-my-profile"><UserRound size={16} />{profile.data ? 'My Profile' : 'Set up profile'}{unread > 0 && <span className="badge-dot">{unread}</span>}</Link>
                <button className="btn btn-ghost btn-sm hide-mobile" onClick={() => signOut({ redirectUrl: basePath || '/' })}>Log out</button>
              </>
            ) : (
              <>
                <Link href="/sign-in" className="btn btn-ghost btn-sm">Log in</Link>
                <Link href="/sign-up?role=student" className="btn btn-primary btn-sm">Join Class Avenue</Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>{children}</main>

      {policy.data?.published && policy.data.content?.trim() && (
        <section id="classavenue-policies" className="page-wrap" style={{ paddingTop: 20, paddingBottom: 20 }}>
          <h3>Class Avenue Policies</h3><p style={{ whiteSpace: 'pre-wrap' }}>{policy.data.content}</p>
        </section>
      )}
      <footer className="footer">
        <div className="page-wrap">
          <div className="footer-top">
            <Brand light />
            <nav className="footer-links">
              <Link href="/tutors">Find Tutors</Link><Link href="/requirements">Find Students</Link>
              <Link href="/guide">How it works</Link><Link href="/settings">Settings</Link><Link href="/contact">Contact us</Link><PublicPolicies />
              {signed && <button style={{ background: 'none', border: 0, color: 'inherit', font: 'inherit', fontWeight: 600, padding: 0 }} onClick={() => signOut({ redirectUrl: basePath || '/' })}>Log out</button>}
            </nav>
          </div>
          <p className="footer-fee">© {new Date().getFullYear()} Class Avenue · Learn. Teach. Grow. · 5% to Class Avenue</p>
        </div>
      </footer>

      <nav className="bottomnav" aria-label="Main">
        <Link href="/" className={active('/') ? 'active' : ''}><HomeIcon size={20} />Home</Link>
        <Link href="/tutors" className={active('/tutors') ? 'active' : ''}><Search size={20} />Tutors</Link>
        <Link href="/requirements" className={active('/requirements') ? 'active' : ''}><Users size={20} />Students</Link>
        <Link href={signed ? '/profile' : '/sign-in'} className={active('/profile') ? 'active' : ''}><UserRound size={20} />{signed ? 'Profile' : 'Log in'}{unread > 0 && <span className="badge-dot">{unread}</span>}</Link>
        <Link href="/settings" className={active('/settings') ? 'active' : ''}><SettingsIcon size={20} />Settings</Link>
      </nav>
    </>
  );
}
