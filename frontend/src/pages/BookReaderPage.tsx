import React, { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, BookOpen, ChevronLeft, ChevronRight, Search, Sparkles } from "lucide-react";
import { apiRequest } from "../api/client";
import { AppLayout } from "../components/Layout";
import { useLang } from "../context/LanguageContext";
import type { TextbookChapter } from "../types";

interface ReaderPage {
  page_number: number;
  chapter_id: number | null;
  chapter_title_ta: string | null;
  content_text: string;
  extraction_method: string;
}

interface ReaderData {
  source_type: string;
  document_id: number;
  title_ta: string;
  standard_class: number | null;
  exam_name: string | null;
  exam_year: number | null;
  total_pages: number;
  chapters: TextbookChapter[];
  pages: ReaderPage[];
}

export const BookReaderPage: React.FC = () => {
  const { docType, docId } = useParams();
  const [searchParams] = useSearchParams();
  const initialPageParam = Number(searchParams.get("page") || "0");
  const { t } = useLang();
  const [data, setData] = useState<ReaderData | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [filterText, setFilterText] = useState("");
  const [fontScale, setFontScale] = useState<"sm" | "base" | "lg">("base");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!docType || !docId) return;
    setLoading(true);
    const endpoint =
      docType === "question_paper"
        ? `/library/question-papers/${docId}/read`
        : `/library/textbooks/${docId}/read`;
    apiRequest<ReaderData>(endpoint)
      .then((res) => {
        setData(res);
        if (initialPageParam > 0 && res.pages.length > 0) {
          const foundIdx = res.pages.findIndex((p) => p.page_number >= initialPageParam);
          setCurrentIdx(foundIdx !== -1 ? foundIdx : 0);
        } else {
          setCurrentIdx(0);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load book reader"))
      .finally(() => setLoading(false));
  }, [docType, docId, initialPageParam]);

  const visiblePages = useMemo(() => {
    if (!data) return [];
    const q = filterText.trim().toLowerCase();
    if (!q) return data.pages;
    return data.pages.filter((p) => p.content_text.toLowerCase().includes(q));
  }, [data, filterText]);

  const activePage = visiblePages[currentIdx] || null;

  const jumpToPage = (pageNum: number) => {
    const idx = visiblePages.findIndex((p) => p.page_number >= pageNum);
    if (idx !== -1) setCurrentIdx(idx);
  };

  return (
    <AppLayout>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/library"
              className="p-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-xl font-bold text-[#0F2342] flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-teal-700" />
                {data?.title_ta || t("நூல் வாசிப்பு", "Book Reader")}
              </h1>
              {data && (
                <p className="text-xs text-slate-500">
                  {data.standard_class ? `${data.standard_class}-ஆம் வகுப்பு · ` : ""}
                  {data.exam_name ? `${data.exam_name} ${data.exam_year} · ` : ""}
                  {data.pages.length} {t("பக்கங்கள் பிரித்தெடுக்கப்பட்டுள்ளன", "extracted pages")}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setFontScale("sm")}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                fontScale === "sm" ? "bg-[#0F2342] text-white" : "bg-white border-slate-200"
              }`}
            >
              A-
            </button>
            <button
              onClick={() => setFontScale("base")}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                fontScale === "base" ? "bg-[#0F2342] text-white" : "bg-white border-slate-200"
              }`}
            >
              A
            </button>
            <button
              onClick={() => setFontScale("lg")}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                fontScale === "lg" ? "bg-[#0F2342] text-white" : "bg-white border-slate-200"
              }`}
            >
              A+
            </button>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <div className="h-64 bg-white rounded-2xl border border-slate-200 animate-pulse" />
        ) : data && data.pages.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
            {t(
              "இந்த ஆவணத்தில் இன்னும் உரைப்பகுதிகள் பிரித்தெடுக்கப்படவில்லை.",
              "No extracted text pages are available for this document yet."
            )}
          </div>
        ) : data ? (
          <div className="grid lg:grid-cols-12 gap-5">
            {/* Chapters + In-book Search */}
            <aside className="lg:col-span-4 space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={filterText}
                    onChange={(e) => {
                      setFilterText(e.target.value);
                      setCurrentIdx(0);
                    }}
                    placeholder={t("நூலுக்குள் தேடு...", "Search inside book...")}
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>

                {data.chapters.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold text-slate-500 uppercase">
                      {t("இயல்கள் (Chapters)", "Chapters")}
                    </p>
                    <div className="max-h-96 overflow-y-auto space-y-1">
                      {data.chapters.map((ch) => (
                        <button
                          key={ch.id}
                          onClick={() => jumpToPage(ch.start_page)}
                          className={`w-full text-left px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
                            activePage?.chapter_id === ch.id
                              ? "bg-teal-50 text-teal-900 border border-teal-200 font-semibold"
                              : "hover:bg-slate-50 text-slate-700"
                          }`}
                        >
                          <div className="flex justify-between gap-2">
                            <span className="truncate">
                              {ch.chapter_number}. {ch.title_ta}
                            </span>
                            <span className="text-slate-400 shrink-0">
                              p.{ch.start_page}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </aside>

            {/* Page Content */}
            <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between min-h-[28rem]">
              {activePage ? (
                <>
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-slate-100">
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <span className="px-2.5 py-1 rounded-lg bg-[#0F2342] text-white">
                          {t(`பக்கம் ${activePage.page_number}`, `Page ${activePage.page_number}`)}
                        </span>
                        {activePage.chapter_title_ta && (
                          <span className="px-2.5 py-1 rounded-lg bg-teal-50 text-teal-800 border border-teal-200">
                            {activePage.chapter_title_ta}
                          </span>
                        )}
                      </div>
                      {activePage.chapter_id && (
                        <Link
                          to={`/practice?chapter_id=${activePage.chapter_id}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          {t("இந்த இயலைப் பயிற்சி செய்", "Practice This Chapter")}
                        </Link>
                      )}
                    </div>

                    <div
                      className={`whitespace-pre-wrap tamil-leading text-slate-800 ${
                        fontScale === "sm"
                          ? "text-sm"
                          : fontScale === "lg"
                          ? "text-lg"
                          : "text-base"
                      }`}
                    >
                      {activePage.content_text}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-6 mt-6 border-t border-slate-100">
                    <button
                      disabled={currentIdx === 0}
                      onClick={() => setCurrentIdx((i) => i - 1)}
                      className="inline-flex items-center gap-1 px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      {t("முந்தைய பக்கம்", "Prev Page")}
                    </button>
                    <span className="text-xs text-slate-500">
                      {currentIdx + 1} / {visiblePages.length}
                    </span>
                    <button
                      disabled={currentIdx >= visiblePages.length - 1}
                      onClick={() => setCurrentIdx((i) => i + 1)}
                      className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-[#0F2342] text-white text-sm font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      {t("அடுத்த பக்கம்", "Next Page")}
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-sm text-slate-500 text-center my-auto">
                  {t("தேடலுக்குப் பொருந்தும் பக்கங்கள் இல்லை.", "No pages match your search filter.")}
                </p>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </AppLayout>
  );
};
