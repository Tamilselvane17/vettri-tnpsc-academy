import React from "react";
import { Link } from "react-router-dom";
import { ClipboardCheck, FileText, Sparkles } from "lucide-react";
import { useLang } from "../context/LanguageContext";

export const ImportantHighlightBanner: React.FC = () => {
  const { t } = useLang();

  return (
    <div className="rounded-2xl bg-gradient-to-r from-[#4C1D95] via-[#6D28D9] to-[#9D174D] border-2 border-amber-300 p-5 text-white shadow-lg flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-300 text-[#3B0764] text-[11px] font-extrabold">
          <Sparkles className="w-3 h-3" />
          {t("புதிய 2027 முக்கியத் தொகுப்பு", "NEW 2027 IMPORTANT COLLECTION")}
        </span>
        <h2 className="font-tamil-display text-lg font-bold text-white">
          {t(
            "10-ஆம் வகுப்பு தமிழ் — 3 முக்கிய PDF வினாத்தாள்கள் & 300 கடின வினாத் தேர்வுகள்",
            "10th Tamil — 3 Important Question Paper PDFs & 300 Hard Mock Tests"
          )}
        </h2>
        <p className="text-xs text-amber-100">
          {t(
            "இயல்கள் 1–3 (100 வினாக்கள்), இயல்கள் 4–6 (100 வினாக்கள்) மற்றும் முழுப் பாடப்பகுதி (100 வினாக்கள்) — தனித்துவ வண்ணத் தேர்வாகவும் PDF-ஆகவும் உள்ளன.",
            "Units 1–3 (100 Qs), Units 4–6 (100 Qs) & Full 10th Syllabus (100 Qs) — available as highlighted online Mock Tests and downloadable PDFs."
          )}
        </p>
      </div>
      <div className="flex flex-wrap gap-2.5 shrink-0">
        <Link
          to="/mock-tests"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-300 hover:bg-amber-200 text-[#3B0764] text-xs font-extrabold shadow-sm transition-colors"
        >
          <ClipboardCheck className="w-4 h-4" />
          {t("முக்கியத் தேர்வுகளை எழுது", "Open Important Mock Tests")}
        </Link>
        <Link
          to="/important-pdfs"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-amber-200/50 text-white text-xs font-bold transition-colors"
        >
          <FileText className="w-4 h-4" />
          {t("முக்கிய PDF-களைப் பார்", "View Important PDFs")}
        </Link>
      </div>
    </div>
  );
};
