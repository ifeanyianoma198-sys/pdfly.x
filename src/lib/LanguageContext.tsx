import { createContext, useContext } from 'react';
import { getTranslations, type AppLanguageCode, type TranslationStrings } from './i18n';

interface LanguageContextValue {
  language: AppLanguageCode;
  t: TranslationStrings;
}

export const LanguageContext = createContext<LanguageContextValue>({
  language: 'en',
  t: getTranslations('en'),
});

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
