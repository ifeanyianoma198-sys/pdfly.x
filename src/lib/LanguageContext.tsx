import { createContext, useContext } from 'react';
import {
  getTranslations,
  resolveLanguageCode,
  type AppLanguageCode,
  type ResolvedLanguageCode,
  type TranslationStrings,
} from './i18n';
import { getExtendedStrings, isRtlLanguageCode, type ExtendedStrings } from './i18nExtras';

interface LanguageContextValue {
  language: AppLanguageCode;
  resolvedLanguage: ResolvedLanguageCode;
  isRtl: boolean;
  t: TranslationStrings;
  ext: ExtendedStrings;
}

export const LanguageContext = createContext<LanguageContextValue>({
  language: 'en',
  resolvedLanguage: 'en',
  isRtl: false,
  t: getTranslations('en'),
  ext: getExtendedStrings('en'),
});

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}

export function buildLanguageContextValue(language: AppLanguageCode): LanguageContextValue {
  const resolvedLanguage = resolveLanguageCode(language);
  return {
    language,
    resolvedLanguage,
    isRtl: isRtlLanguageCode(resolvedLanguage),
    t: getTranslations(language),
    ext: getExtendedStrings(resolvedLanguage),
  };
}
