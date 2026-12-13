import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import enTranslation from './locales/en/translation.json';
import frTranslation from './locales/fr/translation.json';
import deTranslation from './locales/de/translation.json';

const resources = {
  en: { translation: enTranslation },
  fr: { translation: frTranslation },
  de: { translation: deTranslation }
};

// Optional Geolocation detection helper
const detectCountryLanguage = async (callback) => {
  try {
    // Check if user already manually selected a language before
    if (localStorage.getItem('i18nextLng')) return;

    const res = await fetch('https://ipapi.co/json/');
    const data = await res.json();
    const country = data.country_code; // e.g., 'FR', 'DE', 'US'

    if (country === 'FR') {
      callback('fr');
    } else if (country === 'DE') {
      callback('de');
    } else {
      callback('en');
    }
  } catch (e) {
    console.warn("IP Geolocation failed, defaulting to browser language", e);
  }
};

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'en',
    interpolation: { escapeValue: false }
  });

// Run geolocation detection on startup
detectCountryLanguage((lang) => {
  i18n.changeLanguage(lang);
});

export default i18n;