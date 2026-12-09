import React from 'react';
import { Globe2, Moon, Sun } from 'lucide-react';
import { PageHead, Shell } from '@/components/kit';

const languages = [
  ['en', 'English'], ['ml', 'മലയാളം (Malayalam)'], ['hi', 'हिन्दी (Hindi)'],
  ['ta', 'தமிழ் (Tamil)'], ['te', 'తెలుగు (Telugu)'], ['kn', 'ಕನ್ನಡ (Kannada)'],
  ['bn', 'বাংলা (Bengali)'], ['mr', 'मराठी (Marathi)'], ['gu', 'ગુજરાતી (Gujarati)'],
  ['pa', 'ਪੰਜਾਬੀ (Punjabi)'], ['ur', 'اردو (Urdu)'], ['ar', 'العربية (Arabic)'],
  ['fr', 'Français (French)'], ['es', 'Español (Spanish)'], ['pt', 'Português (Portuguese)'],
  ['de', 'Deutsch (German)'], ['it', 'Italiano (Italian)'], ['ru', 'Русский (Russian)'],
  ['zh', '中文 (Chinese)'], ['ja', '日本語 (Japanese)'], ['ko', '한국어 (Korean)'],
  ['id', 'Bahasa Indonesia'], ['ms', 'Bahasa Melayu'], ['th', 'ไทย (Thai)'],
  ['vi', 'Tiếng Việt (Vietnamese)'], ['tr', 'Türkçe (Turkish)'], ['fa', 'فارسی (Persian)'],
  ['ne', 'नेपाली (Nepali)'], ['si', 'සිංහල (Sinhala)'], ['sw', 'Kiswahili (Swahili)'],
];

export default function SettingsPage() {
  const [theme, setTheme] = React.useState<'light' | 'dark'>(() =>
    typeof window !== 'undefined' && localStorage.getItem('learnora-theme') === 'dark' ? 'dark' : 'light'
  );
  const [language, setLanguage] = React.useState(() =>
    typeof window !== 'undefined' ? localStorage.getItem('learnora-language') || 'en' : 'en'
  );

  React.useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('learnora-theme', theme);
  }, [theme]);

  const changeLanguage = (value: string) => {
    setLanguage(value);
    localStorage.setItem('learnora-language', value);
  };

  return (
    <Shell>
      <div className="page-wrap page page-narrow">
        <PageHead title="Settings" sub="Choose how Learnora looks and your preferred app language." />
        <div className="stack">
          <section className="card card-pad stack">
            <div className="row"><Sun size={22} /><div><h2>Screen appearance</h2><p className="muted small">Choose light or dark mode.</p></div></div>
            <div className="row">
              <button type="button" className={`btn ${theme === 'light' ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={theme === 'light'} onClick={() => setTheme('light')}><Sun size={18} />Light mode</button>
              <button type="button" className={`btn ${theme === 'dark' ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}><Moon size={18} />Dark mode</button>
            </div>
          </section>
          <section className="card card-pad stack">
            <div className="row"><Globe2 size={22} /><div><h2>App language</h2><p className="muted small">Choose your preferred language.</p></div></div>
            <select className="input" value={language} onChange={(event) => changeLanguage(event.target.value)} aria-label="App language">
              {languages.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
            <p className="muted small">Your language preference is saved on this device. Full app translations will be added gradually; choosing a language here does not yet translate every screen.</p>
          </section>
        </div>
      </div>
    </Shell>
  );
}
