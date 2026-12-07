import React, { createContext, useContext, useState } from "react";
import type { PreferredLanguage } from "../types";

interface LanguageContextValue {
  lang: PreferredLanguage;
  setLang: (lang: PreferredLanguage) => void;
  toggleLang: () => void;
  t: (ta: string, en: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<PreferredLanguage>(() => {
    const saved = localStorage.getItem("tnpsc_lang");
    return saved === "en" ? "en" : "ta";
  });

  const setLang = (next: PreferredLanguage) => {
    setLangState(next);
    localStorage.setItem("tnpsc_lang", next);
  };

  const toggleLang = () => setLang(lang === "ta" ? "en" : "ta");
  const t = (ta: string, en: string) => (lang === "ta" ? ta : en);

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export function useLang() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLang must be used inside LanguageProvider");
  return ctx;
}
