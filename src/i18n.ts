export type Lang = 'tr' | 'en';
const KEY = 'stack_drift_lang';

function detect(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'tr' || saved === 'en') return saved;
  } catch {
    /* private mode */
  }
  return typeof navigator !== 'undefined' && !/^tr\b/i.test(navigator.language || 'tr') ? 'en' : 'tr';
}

let lang: Lang = detect();
const listeners = new Set<() => void>();

export const getLang = (): Lang => lang;
export function setLang(l: Lang) {
  lang = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* private mode */
  }
  if (typeof document !== 'undefined') document.documentElement.lang = l;
  listeners.forEach((f) => f());
}
export function onLang(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}
/** Both languages live next to each other at the call site. */
export const T = (tr: string, en: string): string => (lang === 'tr' ? tr : en);
export const num = (n: number): string => Math.round(n).toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US');
