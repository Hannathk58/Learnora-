import React from 'react';
import { Languages, Moon, Sun } from 'lucide-react';
import { PageHead, Shell } from '@/components/kit';
import { useLanguage } from '@/lib/i18n';

export default function SettingsPage() {
  const [theme, setTheme] = React.useState<'light' | 'dark'>(() =>
    typeof window !== 'undefined' && localStorage.getItem('learnora-theme') === 'dark' ? 'dark' : 'light'
  );
  const { language, languages, loadingLanguages, changeLanguage } = useLanguage();
  const [languageError, setLanguageError] = React.useState('');

  React.useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('learnora-theme', theme);
  }, [theme]);

  const selectLanguage = async (code: string) => {
    setLanguageError('');
    try { await changeLanguage(code); }
    catch (error) { setLanguageError(error instanceof Error ? error.message : 'Could not change language.'); }
  };

  return (
    <Shell>
      <div className="page-wrap page page-narrow">
        <PageHead title="Settings" sub="Choose your language and how Learnora looks." />
        <div className="stack">
          <section className="card card-pad stack">
            <div className="row"><Languages size={22} /><div><h2>App language</h2><p className="muted small">Choose a language published by Learnora. The app will translate text for which translations have been added.</p></div></div>
            <div className="field">
              <label htmlFor="learnora-language">Language</label>
              <select id="learnora-language" className="input" value={language} disabled={loadingLanguages} onChange={(e) => void selectLanguage(e.target.value)}>
                <option value="en">English</option>
                {languages.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
              </select>
              {loadingLanguages && <small className="muted">Loading available languages…</small>}
              {languageError && <p className="small" role="alert" style={{ color: 'var(--danger)' }}>{languageError}</p>}
              {!loadingLanguages && languages.length === 0 && <small className="muted">More languages will appear here when the Learnora admin publishes them.</small>}
            </div>
          </section>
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
