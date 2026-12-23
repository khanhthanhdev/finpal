// The interface language, chosen by each reader and kept in the browser. It is read once when the page loads and
// switching reloads it, so labels can be plain constants. Text a person or the model wrote (advice, answers,
// notes) stays in the language it was written in.
export type Lang = 'vi' | 'en';

export const LANG: Lang = localStorage.getItem('lang') === 'en' ? 'en' : 'vi';

document.documentElement.lang = LANG;

export function setLang(lang: Lang) {
  localStorage.setItem('lang', lang);
  window.location.reload();
}

/** The one of two wordings for the reader's language: tr('Đăng nhập', 'Sign in'). */
export const tr = <T>(vi: T, en: T): T => (LANG === 'en' ? en : vi);

// en-GB keeps dates as dd/mm/yyyy in English too.
export const LOCALE = tr('vi-VN', 'en-GB');
