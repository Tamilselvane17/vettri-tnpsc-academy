import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  BookOpen,
  ClipboardCheck,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Sparkles,
  X,
} from "lucide-react";
import { AppLayout } from "../components/Layout";
import { useLang } from "../context/LanguageContext";

interface ImportantPdfItem {
  id: string;
  title_ta: string;
  title_en: string;
  badge_ta: string;
  badge_en: string;
  pdf_url: string;
  filename: string;
  pages: number;
  questions_count: number;
  marks: number;
  duration_minutes: number;
  difficulty: string;
  description_ta: string;
  description_en: string;
  highlights_ta: string[];
  highlights_en: string[];
}

const IMPORTANT_PDFS: ImportantPdfItem[] = [
  {
    id: "10th-units-1-3",
    title_ta: "10-ஆம் வகுப்பு தமிழ் (இயல்கள் 1, 2, 3) — 100 கடின வினாக்கள்",
    title_en: "10th Tamil (Units 1, 2 & 3) — 100 Hard Questions",
    badge_ta: "⭐ முக்கியத் தொகுப்பு · இயல்கள் 1–3",
    badge_en: "⭐ Important Collection · Units 1–3",
    pdf_url: "/pdfs/10th-tamil-units-1-to-3-hard-100.pdf",
    filename: "TNPSC_Group4_2027_10th_Tamil_Units_1-3_Hard_100.pdf",
    pages: 29,
    questions_count: 100,
    marks: 100,
    duration_minutes: 90,
    difficulty: "Hard (கடினம்)",
    description_ta:
      "TNPSC Group IV (2027) தேர்விற்காகப் பத்தாம் வகுப்பு பொதுத்தமிழ் இயல் 1 (மொழி), இயல் 2 (இயற்கை), மற்றும் இயல் 3 (பண்பாடு) ஆகிய மூன்று இயல்களிலிருந்தும் தேர்வு செய்யப்பட்ட 100 கடினமான முக்கிய வினாக்கள். பயிற்சி OMR விடைத்தாள் மற்றும் அனைத்து வினாக்களுக்கும் விரிவான விளக்கங்களுடன் கூடிய முழுமையான PDF.",
    description_en:
      "100 high-difficulty TNPSC Group IV (2027) important questions curated from 10th Standard Tamil Units 1 (Language), 2 (Nature), and 3 (Culture). Includes a printable OMR sheet (page 19) and detailed Tamil explanations for every question (pages 20–29).",
    highlights_ta: [
      "பக்கம் 1–18: இயல் 1–3 சார்ந்த 100 கடினமான பல்தேர்வு வினாக்கள்",
      "பக்கம் 19: சுயபயிற்சி OMR விடைத்தாள் (100 வினாக்கள்)",
      "பக்கம் 20–29: 100 வினாக்களுக்கும் சரியான விடை & விரிவான விளக்கங்கள்",
      "கூற்று-காரணம், பொருத்துக, இலக்கண நுட்ப வினாக்கள்",
    ],
    highlights_en: [
      "Pages 1–18: 100 hard MCQs covering Units 1, 2 & 3",
      "Page 19: Printable practice OMR answer sheet",
      "Pages 20–29: Complete answer key & detailed Tamil explanations",
      "Statement, matching & deep grammar application questions",
    ],
  },
  {
    id: "10th-units-4-6",
    title_ta: "10-ஆம் வகுப்பு தமிழ் (இயல்கள் 4, 5, 6) — 100 கடின வினாக்கள்",
    title_en: "10th Tamil (Units 4, 5 & 6) — 100 Hard Questions",
    badge_ta: "⭐ முக்கியத் தொகுப்பு · இயல்கள் 4–6",
    badge_en: "⭐ Important Collection · Units 4–6",
    pdf_url: "/pdfs/10th-tamil-units-4-to-6-hard-100.pdf",
    filename: "TNPSC_Group4_2027_10th_Tamil_Units_4-6_Hard_100.pdf",
    pages: 29,
    questions_count: 100,
    marks: 100,
    duration_minutes: 90,
    difficulty: "Hard (கடினம்)",
    description_ta:
      "TNPSC Group IV (2027) தேர்விற்காகப் பத்தாம் வகுப்பு பொதுத்தமிழ் இயல் 4 (அறிவியல், தொழில்நுட்பம் — செயற்கை நுண்ணறிவு, பெருமாள் திருமொழி, பரிபாடல், விண்ணைத் தாண்டிய தன்னம்பிக்கை), இயல் 5 (கல்வி — மொழிபெயர்ப்புக் கல்வி, நீதி வெண்பா, திருவிளையாடற் புராணம், வினா-விடை வகைகள், பொருள்கோள்), மற்றும் இயல் 6 (கலை, அழகியல், புதுமைகள் — நிகழ்கலை, முத்துக்குமாரசாமி பிள்ளைத்தமிழ், கம்பராமாயணம், அகப்பொருள் இலக்கணம், திருக்குறள்) ஆகிய இயல்களிலிருந்து 100 கடினமான முக்கிய வினாக்கள்.",
    description_en:
      "100 high-difficulty TNPSC Group IV (2027) important questions curated from 10th Standard Tamil Units 4 (Science & Technology), 5 (Education & Grammar), and 6 (Art, Aesthetics & Akapporul). Includes printable OMR sheet (page 19) and complete Tamil explanations (pages 20–29).",
    highlights_ta: [
      "பக்கம் 1–18: இயல் 4–6 சார்ந்த 100 கடினமான பல்தேர்வு வினாக்கள்",
      "பக்கம் 19: சுயபயிற்சி OMR விடைத்தாள் (100 வினாக்கள்)",
      "பக்கம் 20–29: 100 வினாக்களுக்கும் சரியான விடை & விரிவான விளக்கங்கள்",
      "வழு-வழாநிலை, பொருள்கோள், அகப்பொருள், திருக்குறள் நுட்ப வினாக்கள்",
    ],
    highlights_en: [
      "Pages 1–18: 100 hard MCQs covering Units 4, 5 & 6",
      "Page 19: Printable practice OMR answer sheet",
      "Pages 20–29: Complete answer key & detailed Tamil explanations",
      "Deep grammar application, Porulkol, Akapporul & Thirukkural MCQs",
    ],
  },
  {
    id: "10th-units-7-9",
    title_ta: "10-ஆம் வகுப்பு தமிழ் (இயல்கள் 7, 8, 9) — 100 கடின வினாக்கள்",
    title_en: "10th Tamil (Units 7, 8 & 9) — 100 Hard Questions",
    badge_ta: "⭐ முக்கியத் தொகுப்பு · இயல்கள் 7–9",
    badge_en: "⭐ Important Collection · Units 7–9",
    pdf_url: "/pdfs/10th-tamil-units-7-to-9-hard-100.pdf",
    filename: "TNPSC_Group4_2027_10th_Tamil_Units_7-9_Hard_100.pdf",
    pages: 29,
    questions_count: 100,
    marks: 100,
    duration_minutes: 90,
    difficulty: "Hard (கடினம்)",
    description_ta:
      "TNPSC Group IV (2027) தேர்விற்காகப் பத்தாம் வகுப்பு பொதுத்தமிழ் இயல் 7 (விதைநெல் — சிற்றகல் ஒளி, ஏர் புதிதா?, மெய்க்கீர்த்தி, சிலப்பதிகாரம், புறப்பொருள்), இயல் 8 (பெருவழி — சங்க இலக்கியத்தில் அறம், ஞானம், காலக்கணிதம், இராமானுசர், பா வகை அலகிடுதல்), மற்றும் இயல் 9 (அன்பின் மொழி — ஜெயகாந்தம், சித்தாளு, தேம்பாவணி, ஒருவன் இருக்கிறான், அணி இலக்கணம், திருக்குறள்) ஆகிய இயல்களிலிருந்து 100 கடினமான முக்கிய வினாக்கள்.",
    description_en:
      "100 high-difficulty TNPSC Group IV (2027) important questions curated from 10th Standard Tamil Units 7 (Purapporul & Silappathikaram), 8 (Prosody/Alagiduthal & Sangam Ethics), and 9 (Thembavani, Ani Ilakkanam & Thirukkural). Includes printable OMR sheet (page 19) and complete explanations (pages 20–29).",
    highlights_ta: [
      "பக்கம் 1–18: இயல் 7–9 சார்ந்த 100 கடினமான பல்தேர்வு வினாக்கள்",
      "பக்கம் 19: சுயபயிற்சி OMR விடைத்தாள் (100 வினாக்கள்)",
      "பக்கம் 20–29: 100 வினாக்களுக்கும் சரியான விடை & விரிவான விளக்கங்கள்",
      "புறத்திணை, அலகிடுதல், அணி இலக்கணம், திருக்குறள் நுட்ப வினாக்கள்",
    ],
    highlights_en: [
      "Pages 1–18: 100 hard MCQs covering Units 7, 8 & 9",
      "Page 19: Printable practice OMR answer sheet",
      "Pages 20–29: Complete answer key & detailed Tamil explanations",
      "Purathinai, Tamil prosody (Alagiduthal), Ani & Thirukkural MCQs",
    ],
  },
  {
    id: "10th-full-syllabus",
    title_ta: "10-ஆம் வகுப்பு தமிழ் முழுப் பாடப்பகுதி — 100 கடின வினாக்கள்",
    title_en: "10th Tamil Full Syllabus — 100 Hard Group 4 Questions",
    badge_ta: "⭐ முக்கியத் தொகுப்பு · முழு 10-ஆம் வகுப்பு",
    badge_en: "⭐ Important Collection · Full 10th Syllabus",
    pdf_url: "/pdfs/10th-tamil-full-group4-hard-100.pdf",
    filename: "TNPSC_Group4_2027_10th_Tamil_Full_Hard_100.pdf",
    pages: 14,
    questions_count: 100,
    marks: 100,
    duration_minutes: 90,
    difficulty: "Hard (கடினம்)",
    description_ta:
      "10-ஆம் வகுப்பு தமிழ் முழுப் பாடப்புத்தகத்தின் செய்யுள், உரைநடை, துணைப்பாடம், இலக்கணம் மற்றும் திருக்குறள் ஆகிய அனைத்துப் பகுதிகளையும் உள்ளடக்கிய 100 கடினமான மாதிரி வினாத்தாள் (2027 Group IV தேர்வுப் பயிற்சி). விடைக்குறிப்பு மற்றும் விளக்கங்களுடன் ஒரே தொகுப்பாக வழங்கப்பட்டுள்ளது.",
    description_en:
      "Full-syllabus 10th Standard Tamil 100-question hard mock paper designed for TNPSC Group IV (2027) preparation. Covers prose, poetry, supplementary lessons, grammar, and Thirukkural along with answer keys and concise explanations.",
    highlights_ta: [
      "பக்கம் 1–9: முழு 10-ஆம் வகுப்பு பாடத்திட்ட 100 கடின வினாக்கள்",
      "பக்கம் 10: 1 முதல் 100 வினாக்களுக்கான விடைக்குறிப்பு அட்டவணை",
      "பக்கம் 11–14: அனைத்து வினாக்களுக்கும் முக்கியக் குறிப்பு விளக்கங்கள்",
      "TNPSC Group IV & VAO முழு நீளத் தேர்வுத் தரத்தில் வடிவமைக்கப்பட்டது",
    ],
    highlights_en: [
      "Pages 1–9: 100 hard full-syllabus 10th Tamil MCQs",
      "Page 10: Consolidated answer key table (Q1–Q100)",
      "Pages 11–14: Explanatory notes for all 100 questions",
      "Calibrated to TNPSC Group IV & VAO full exam standards",
    ],
  },
];

export const ImportantPdfsPage: React.FC = () => {
  const { t } = useLang();
  const [previewPdf, setPreviewPdf] = useState<ImportantPdfItem | null>(null);

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Hero Banner */}
        <div className="rounded-3xl bg-gradient-to-br from-[#4C1D95] via-[#6D28D9] to-[#9D174D] text-white p-6 sm:p-8 border-2 border-amber-300 ring-4 ring-amber-400/20 shadow-xl">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-2 max-w-3xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-xs font-bold tracking-wide">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                {t("2027 TNPSC GROUP IV சிறப்புத் தொகுப்பு", "2027 TNPSC GROUP IV SPECIAL COLLECTION")}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold font-tamil-display text-white flex items-center gap-3">
                <FileText className="w-7 h-7 text-amber-300 shrink-0" />
                {t("முக்கிய வினாத்தாள் PDF தொகுப்புகள்", "Important Question Paper PDFs")}
              </h1>
              <p className="text-sm text-slate-200 tamil-leading">
                {t(
                  "10-ஆம் வகுப்பு பொதுத்தமிழ் கடின வினாக்களின் அதிகாரப்பூர்வ பயிற்சி PDF-களைப் பார்வையிடவும், பதிவிறக்கவும் மற்றும் நேரடி ஆன்லைன் மாதிரித் தேர்வாகவும் எழுதவும்.",
                  "Preview, download, or attempt these curated 10th Standard Tamil hard question papers as interactive timed mock tests."
                )}
              </p>
            </div>
            <Link
              to="/mock-tests"
              className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-[#0F2342] font-bold text-sm shadow-md transition-colors"
            >
              <ClipboardCheck className="w-4 h-4" />
              {t("மாதிரித் தேர்வுகளுக்குச் செல்", "Go to Mock Tests")}
            </Link>
          </div>
        </div>

        {/* PDF Cards */}
        <div className="grid md:grid-cols-2 gap-6">
          {IMPORTANT_PDFS.map((pdf) => (
            <div
              key={pdf.id}
              className="bg-white rounded-3xl border-2 border-amber-300/80 shadow-md overflow-hidden flex flex-col justify-between hover:shadow-xl transition-shadow"
            >
              <div>
                <div className="bg-gradient-to-r from-[#581C87] to-[#9D174D] px-6 py-4 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-300 text-[#3B0764] text-xs font-extrabold">
                    <Award className="w-3.5 h-3.5" />
                    {t(pdf.badge_ta, pdf.badge_en)}
                  </span>
                  <span className="text-xs font-mono-num text-amber-200 font-semibold">
                    {pdf.pages} {t("பக்கங்கள்", "Pages")} · PDF
                  </span>
                </div>

                <div className="p-6 space-y-4">
                  <h2 className="text-lg sm:text-xl font-bold text-[#0F2342] font-tamil-display leading-snug">
                    {t(pdf.title_ta, pdf.title_en)}
                  </h2>

                  <p className="text-sm text-slate-600 tamil-leading">
                    {t(pdf.description_ta, pdf.description_en)}
                  </p>

                  {/* Stats grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                    <div className="rounded-xl bg-amber-50/80 border border-amber-200 px-3 py-2 text-center">
                      <p className="text-[11px] text-amber-800 font-semibold">{t("வினாக்கள்", "Questions")}</p>
                      <p className="text-base font-bold text-[#0F2342] font-mono-num">{pdf.questions_count}</p>
                    </div>
                    <div className="rounded-xl bg-indigo-50/80 border border-indigo-200 px-3 py-2 text-center">
                      <p className="text-[11px] text-indigo-800 font-semibold">{t("மதிப்பெண்", "Marks")}</p>
                      <p className="text-base font-bold text-[#0F2342] font-mono-num">{pdf.marks}</p>
                    </div>
                    <div className="rounded-xl bg-teal-50/80 border border-teal-200 px-3 py-2 text-center">
                      <p className="text-[11px] text-teal-800 font-semibold">{t("நேரம்", "Duration")}</p>
                      <p className="text-base font-bold text-[#0F2342] font-mono-num">
                        {pdf.duration_minutes} {t("நி.", "m")}
                      </p>
                    </div>
                    <div className="rounded-xl bg-rose-50/80 border border-rose-200 px-3 py-2 text-center">
                      <p className="text-[11px] text-rose-800 font-semibold">{t("நிலை", "Level")}</p>
                      <p className="text-sm font-bold text-rose-700 mt-0.5">{t("கடினம்", "Hard")}</p>
                    </div>
                  </div>

                  {/* Inside the PDF breakdown */}
                  <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2">
                    <p className="text-xs font-bold text-[#0F2342] uppercase tracking-wide flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-teal-700" />
                      {t("இந்த PDF-இல் உள்ளவை:", "What's inside this PDF:")}
                    </p>
                    <ul className="space-y-1.5 text-xs text-slate-700">
                      {t(pdf.highlights_ta.join("||"), pdf.highlights_en.join("||"))
                        .split("||")
                        .map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                            <span>{item}</span>
                          </li>
                        ))}
                    </ul>
                  </div>
                </div>
              </div>

              {/* Action buttons */}
              <div className="px-6 pb-6 pt-2 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setPreviewPdf(pdf)}
                  className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2342] hover:bg-[#16325C] text-white text-sm font-semibold cursor-pointer transition-colors"
                >
                  <Eye className="w-4 h-4" />
                  {t("PDF பார்வை", "Preview PDF")}
                </button>
                <a
                  href={pdf.pdf_url}
                  download={pdf.filename}
                  className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0F2342] text-sm font-bold transition-colors"
                >
                  <Download className="w-4 h-4" />
                  {t("பதிவிறக்கு", "Download")}
                </a>
                <Link
                  to="/mock-tests"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-teal-700 bg-teal-50 hover:bg-teal-100 text-teal-900 text-sm font-semibold transition-colors"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  {t("இதை ஆன்லைன் மாதிரித் தேர்வாக எழுதுக", "Attempt as Online Mock Test")}
                </Link>
              </div>
            </div>
          ))}
        </div>

        {/* Preview Modal */}
        {previewPdf && (
          <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-5xl w-full overflow-hidden shadow-2xl border border-slate-200 flex flex-col max-h-[92vh]">
              <div className="px-5 py-3.5 bg-[#0F2342] text-white flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-sm truncate">{t(previewPdf.title_ta, previewPdf.title_en)}</p>
                  <p className="text-[11px] text-amber-300">
                    {previewPdf.pages} {t("பக்கங்கள்", "Pages")} · {previewPdf.questions_count}{" "}
                    {t("கடின வினாக்கள்", "Hard Questions")}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={previewPdf.pdf_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold text-white"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {t("புதிய தாவலில் திற", "Open Tab")}
                  </a>
                  <button
                    type="button"
                    onClick={() => setPreviewPdf(null)}
                    className="p-1.5 rounded-lg hover:bg-white/15 text-white cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <div className="flex-1 bg-slate-100 p-2">
                <iframe
                  title={previewPdf.title_en}
                  src={previewPdf.pdf_url}
                  className="w-full h-[76vh] rounded-xl bg-white border border-slate-200"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
};
