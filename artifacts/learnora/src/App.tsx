import { type ReactNode, useEffect, useRef } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ClerkProvider, SignIn, SignUp, useClerk } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { Link, Redirect, Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import { BookOpen, ShieldCheck } from 'lucide-react';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import HomePage from '@/pages/home';
import { SearchPage, TutorProfilePage } from '@/pages/tutors';
import { NewRequirementPage, RequirementDetail, RequirementsPage } from '@/pages/requirements';
import ProfilePage from '@/pages/profile';
import AdminPage from '@/pages/admin';
import { ContactPage, GuidePage } from '@/pages/info';
import SettingsPage from '@/pages/settings';
import { basePath } from '@/lib/site';\nimport { LanguageProvider } from '@/lib/i18n';

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 15000, refetchOnWindowFocus: true } } });
const clerkPubKey = publishableKeyFromHost(window.location.hostname, import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const stripBase = (path: string) => (basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path);

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: { logoPlacement: 'inside' as const, logoLinkUrl: basePath || '/', logoImageUrl: `${window.location.origin}${basePath}/logo.svg` },
  variables: {
    colorPrimary: '#4f46e5', colorForeground: '#1a1f3d', colorMutedForeground: '#5d6585', colorDanger: '#c93c3c',
    colorBackground: '#ffffff', colorInput: '#ffffff', colorInputForeground: '#1a1f3d', colorNeutral: '#e3e6f3',
    fontFamily: 'DM Sans', borderRadius: '0.8rem',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-white rounded-2xl w-[440px] max-w-full overflow-hidden',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    formButtonPrimary: 'bg-[#4f46e5] hover:bg-[#4038c9] text-white',
    footerActionLink: 'text-[#4f46e5] font-semibold',
    formFieldInput: 'border-[#e3e6f3] bg-white text-[#1a1f3d]',
  },
};

function AuthPage({ kind }: { kind: 'in' | 'up' }) {
  const requested = new URLSearchParams(window.location.search).get('role');
  const role = ['student', 'tutor', 'parent'].includes(requested ?? '') ? (requested as string) : 'student';
  const label = role === 'tutor' ? 'Tutor' : role === 'parent' ? 'Parent / Guardian' : 'Student';
  return (
    <div className="hero" style={{ minHeight: '100vh' }}>
      <div className="page-wrap" style={{ maxWidth: 520, paddingBlock: 28 }}>
        <div className="stack" style={{ alignItems: 'center' }}>
          <Link href="/" className="brand"><span className="brand-mark"><BookOpen size={19} /></span><span>learnora<b>.</b></span></Link>
          {kind === 'up' && <p className="muted center">Creating a <strong>{label}</strong> account. Next you will add a few details to finish your profile.</p>}
          <p className="muted small"><ShieldCheck size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> Email verification keeps accounts safe</p>
          {kind === 'in'
            ? <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} forceRedirectUrl={`${basePath}/profile`} />
            : <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} forceRedirectUrl={`${basePath}/profile?role=${encodeURIComponent(role)}`} />}
          <Link href="/" className="back-link">← Back to Learnora</Link>
        </div>
      </div>
    </div>
  );
}

function ClerkCacheInvalidator() {
  const { addListener } = useClerk();
  const client = useQueryClient();
  const prev = useRef<string | null | undefined>(undefined);
  useEffect(() => addListener(({ user }) => {
    const id = user?.id ?? null;
    if (prev.current !== undefined && prev.current !== id) client.clear();
    prev.current = id;
  }), [addListener, client]);
  return null;
}

function Guarded({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();
  return (
    <ClerkProvider
      publishableKey={clerkPubKey} proxyUrl={clerkProxyUrl} appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`}
      localization={{ signIn: { start: { title: 'Welcome back', subtitle: 'Log in to Learnora' } }, signUp: { start: { title: 'Join Learnora', subtitle: 'Create your free account' } } }}
      routerPush={(to) => setLocation(stripBase(to))} routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkCacheInvalidator />
        <TooltipProvider>
          <Guarded>
            <Switch>
              <Route path="/" component={HomePage} />
              <Route path="/sign-in/*?" component={() => <AuthPage kind="in" />} />
              <Route path="/sign-up/*?" component={() => <AuthPage kind="up" />} />
              <Route path="/tutors" component={SearchPage} />
              <Route path="/tutors/:id">{(p) => <TutorProfilePage id={p.id} />}</Route>
              <Route path="/requirements" component={RequirementsPage} />
              <Route path="/requirements/new" component={NewRequirementPage} />
              <Route path="/requirements/:id">{(p) => <RequirementDetail id={p.id} />}</Route>
              <Route path="/profile" component={ProfilePage} />
              <Route path="/messages">{() => <Redirect to="/profile?tab=messages" />}</Route>
              <Route path="/classes">{() => <Redirect to="/profile?tab=classes" />}</Route>
              <Route path="/applications">{() => <Redirect to="/profile?tab=applications" />}</Route>
              <Route path="/dashboard">{() => <Redirect to="/profile" />}</Route>
              <Route path="/guide" component={GuidePage} />
              <Route path="/settings" component={SettingsPage} />
              <Route path="/contact" component={ContactPage} />
              <Route path="/admin" component={AdminPage} />
              <Route component={NotFound} />
            </Switch>
          </Guarded>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

export default function App() {
  if (!clerkPubKey) throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY. Copy .env.example to .env and fill it in.');
  return <WouterRouter base={basePath}><LanguageProvider><ClerkProviderWithRoutes /></LanguageProvider></WouterRouter>;
}
