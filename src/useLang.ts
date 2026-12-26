import { useSyncExternalStore } from 'react';
import { getLang, Lang, onLang } from './i18n';

/** Re-renders the caller (and everything below it) when the language changes. */
export const useLang = (): Lang => useSyncExternalStore(onLang, getLang);
