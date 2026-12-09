import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

type Language = { code: string; name: string };
type LanguageContextValue = {
  language: string;
  languages: Language[];
  loadingLanguages: boolean;
  changeLanguage: (code: string) => Promise<void>;
};
const LanguageContext = createContext<LanguageContextValue>({
  language: 'en', languages: [], loadingLanguages: true, changeLanguage: async () => {},
});
const originalText = new WeakMap<Text, string>();
const appliedText = new WeakMap<Text, string>();
const originalAttributes = new WeakMap<Element, Record<string, string>>();
const appliedAttributes = new WeakMap<Element, Record<string, string>>();
const TRANSLATABLE_ATTRIBUTES = ['placeholder', 'title', 'aria-label'];

function translatePage(dictionary: Record<string, string>) {
  if (typeof document === 'undefined' || !document.body) return;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const textNode = node as Text;
    const parent = textNode.parentElement;
    if (!parent || parent.closest('script,style,noscript,textarea,pre,code,[data-no-translate]')) continue;
    const current = textNode.nodeValue ?? '';
    let source = originalText.get(textNode);
    const last = appliedText.get(textNode);
    if (source === undefined || (current !== last && current !== source)) {
      source = current;
      originalText.set(textNode, source);
    }
    const trimmed = source.trim();
    if (!trimmed) continue;
    const translated = dictionary[trimmed];
    if (translated && translated !== trimmed) {
      const leading = source.match(/^\\s*/)?.[0] ?? '';
      const trailing = source.match(/\\s*$/)?.[0] ?? '';
      const result = leading + translated + trailing;
      if (current !== result) textNode.nodeValue = result;
      appliedText.set(textNode, result);
    } else {
      if (current !== source) textNode.nodeValue = source;
      appliedText.set(textNode, source);
    }
  }
  document.querySelectorAll('*').forEach((element) => {
    if (element.closest('script,style,noscript,textarea,pre,code,[data-no-translate]')) return;
    const originals = originalAttributes.get(element) ?? {};
    const applied = appliedAttributes.get(element) ?? {};
    for (const attribute of TRANSLATABLE_ATTRIBUTES) {
      const current = element.getAttribute(attribute);
      if (current === null) continue;
      let source = originals[attribute];
      if (source === undefined || (current !== applied[attribute] && current !== source)) {
        source = current;
        originals[attribute] = source;
      }
      const result = dictionary[source] ?? source;
      if (current !== result) element.setAttribute(attribute, result);
      applied[attribute] = result;
    }
    originalAttributes.set(element, originals);
    appliedAttributes.set(element, applied);
  });
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguage] = useState(() => {
    try { return localStorage.getItem('learnora-language') || 'en'; } catch { return 'en'; }
  });
  const [languages, setLanguages] = useState<Language[]>([]);
  const [loadingLanguages, setLoadingLanguages] = useState(true);
  const [dictionary, setDictionary] = useState<Record<string, string>>({});

  useEffect(() => {
    let alive = true;
    fetch('/api/public/languages').then(async (r) => r.ok ? r.json() : []).then((rows) => {
      if (alive) setLanguages(Array.isArray(rows) ? rows : []);
    }).catch(() => {}).finally(() => { if (alive) setLoadingLanguages(false); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let alive = true;
    if (language === 'en') { setDictionary({}); return; }
    fetch('/api/public/translations/' + encodeURIComponent(language)).then(async (r) => {
      if (!r.ok) throw new Error('Language unavailable');
      return r.json();
    }).then((data) => {
      if (alive) setDictionary(data?.translations && typeof data.translations === 'object' ? data.translations : {});
    }).catch(() => { if (alive) { setDictionary({}); setLanguage('en'); try { localStorage.setItem('learnora-language', 'en'); } catch {} } });
    return () => { alive = false; };
  }, [language]);

  useEffect(() => {
    translatePage(dictionary);
    const observer = new MutationObserver(() => translatePage(dictionary));
    if (document.body) observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [dictionary]);

  const changeLanguage = async (code: string) => {
    const allowed = code === 'en' || languages.some((item) => item.code === code);
    if (!allowed) return;
    if (code === 'en') {
      setDictionary({});
      setLanguage('en');
      try { localStorage.setItem('learnora-language', 'en'); } catch {}
      return;
    }
    try {
      const response = await fetch('/api/public/translations/' + encodeURIComponent(code));
      if (!response.ok) throw new Error('Could not load this language.');
      const data = await response.json();
      setDictionary(data?.translations && typeof data.translations === 'object' ? data.translations : {});
      setLanguage(code);
      try { localStorage.setItem('learnora-language', code); } catch {}
    } catch {
      throw new Error('This language could not be loaded. Please try again.');
    }
  };

  const value = useMemo(() => ({ language, languages, loadingLanguages, changeLanguage }), [language, languages, loadingLanguages]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}
