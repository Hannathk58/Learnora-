import React from 'react';
import { Moon, Sun } from 'lucide-react';

import { PageHead, Shell } from '@/components/kit';

export default function SettingsPage() {
  const [theme, setTheme] = React.useState<'light' | 'dark'>(() =>
    typeof window !== 'undefined' && localStorage.getItem('learnora-theme') === 'dark' ? 'dark' : 'light'
  );

  React.useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('learnora-theme', theme);
  }, [theme]);

  return (
    <Shell>
      <div className="page-wrap page page-narrow">
        <PageHead title="Settings" sub="Choose how Class Avenue looks." />
        <div className="stack">
          <section className="card card-pad stack">
            <div className="row"><Sun size={22} /><div><h2>Screen appearance</h2><p className="muted small">Choose light or dark mode.</p></div></div>
            <div className="row">
              <button type="button" className={`btn ${theme === 'light' ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={theme === 'light'} onClick={() => setTheme('light')}><Sun size={18} />Light mode</button>
              <button type="button" className={`btn ${theme === 'dark' ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}><Moon size={18} />Dark mode</button>
            </div>
          </section>
        </div>
      </div>
    </Shell>
  );
}
