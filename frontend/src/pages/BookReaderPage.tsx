import React, { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileImage,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { apiRequest, fetchAuthorizedPdfBlobUrl } from "../api/client";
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
  const [zoomPct, setZoomPct] = useState(100);
  const [pageImageUrl, setPageImageUrl] = useState<string | null>(null);
  const [imageLoading, setImageLoading] = useState(false);
  const [jumpInput, setJumpInput] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const apiDocSegment = docType === "question_paper" ? "question-papers" : "textbooks";

  useEffect(() => {
    if (!docType || !docId) return;
    setLoading(true);
    setError("");
    apiRequest<ReaderData>(`/library/${apiDocSegment}/${docId}/read`)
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
  }, [apiDocSegment, docType, docId, initialPageParam]);

  const pages = data?.pages || [];
  const activePage = pages[currentIdx] || null;

  useEffect(() => {
    if (!activePage || !docId) return;
    let cancelled = false;
    let createdUrl: string | null = null;
    setImageLoading(true);
    fetchAuthorizedPdfBlobUrl(`/library/${apiDocSegment}/${docId}/page-image/${activePage.page_number}`)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setPageImageUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      })
      .catch(() => {
        if (!cancelled) setPageImageUrl(null);
      })
      .finally(() => {
        if (!cancelled) setImageLoading(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [apiDocSegment, docId, activePage?.page_number]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === "INPUT") return;
      if (e.key === "ArrowLeft" && currentIdx > 0) {
        setCurrentIdx((i) => i - 1);
      } else if (e.key === "ArrowRight" && currentIdx < pages.length - 1) {
        setCurrentIdx((i) => i + 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentIdx, pages.length]);

  const jumpToPage = (pageNum: number) => {
    const idx = pages.findIndex((p) => p.page_number >= pageNum);
    if (idx !== -1) setCurrentIdx(idx);
  };

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(jumpInput);
    if (num >= 1) {
      jumpToPage(num);
      setJumpInput("");
    }
  };

  const handleOpenFullPdf = async () => {
    if (!docId) return;
    try {
      const url = await fetchAuthorizedPdfBlobUrl(`/library/${apiDocSegment}/${docId}/preview`);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open PDF");
    }
  };

  return (
    <AppLayout>
      <div className="space-y-5">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/library"
              className="card-3d p-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-xl font-bold text-[#0F2342] flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-teal-700" />
                {data?.title_ta || t("நூல் வாசிப்பு", "HD Book Reader")}
              </h1>
              {data && (
                <p className="text-xs text-slate-500">
                  {data.standard_class ? `${data.standard_class}-ஆம் வகுப்பு · ` : ""}
                  {data.exam_name ? `${data.exam_name} ${data.exam_year} · ` : ""}
                  {pages.length} {t("அசல் HD பக்கங்கள்", "HD original PDF pages")}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold">
              <FileImage className="w-3.5 h-3.5" />
              {t("அசல் HD PDF பக்கம்", "HD Original PDF")}
            </span>

            <div className="inline-flex items-center rounded-xl bg-white border border-slate-200 p-1 gap-1">
              <button
                type="button"
                onClick={() => setZoomPct((z) => Math.max(75, z - 15))}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700 cursor-pointer"
                title={t("சிறிதாக்கு", "Zoom Out")}
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="px-2 text-xs font-semibold font-mono-num text-[#0F2342]">
                {zoomPct}%
              </span>
              <button
                type="button"
                onClick={() => setZoomPct((z) => Math.min(175, z + 15))}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700 cursor-pointer"
                title={t("பெரிதாக்கு", "Zoom In")}
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleOpenFullPdf}
              className="card-3d inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0F2342] text-white text-xs font-semibold cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {t("முழு PDF திற", "Full PDF")}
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
        ) : data && pages.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
            {t(
              "இந்த ஆவணத்திற்கான HD PDF பக்கங்கள் கிடைக்கவில்லை.",
              "HD original PDF pages are not available for this document."
            )}
          </div>
        ) : data ? (
          <div className="grid lg:grid-cols-12 gap-5">
            {/* Chapters + Page Jump */}
            <aside className="lg:col-span-4 space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-xs">
                <form onSubmit={handleJumpSubmit} className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    max={data.total_pages || pages.length}
                    value={jumpInput}
                    onChange={(e) => setJumpInput(e.target.value)}
                    placeholder={t("பக்க எண் செல்...", "Jump to page #")}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-teal-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-xl bg-[#0F2342] text-white text-xs font-semibold cursor-pointer"
                  >
                    {t("செல்", "Go")}
                  </button>
                </form>

                {data.chapters.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold text-slate-500 uppercase">
                      {t("இயல்கள் (Chapters)", "Chapters")}
                    </p>
                    <div className="max-h-[28rem] overflow-y-auto space-y-1 pr-1">
                      {data.chapters.map((ch) => (
                        <button
                          key={ch.id}
                          onClick={() => jumpToPage(ch.start_page)}
                          className={`w-full text-left px-3 py-2 rounded-xl text-xs transition-all cursor-pointer ${
                            activePage?.chapter_id === ch.id
                              ? "bg-teal-50 text-teal-900 border border-teal-300 font-semibold shadow-2xs"
                              : "hover:bg-slate-50 text-slate-700"
                          }`}
                        >
                          <div className="flex justify-between gap-2">
                            <span className="truncate">
                              {ch.chapter_number}. {ch.title_ta}
                            </span>
                            <span className="text-slate-400 shrink-0 font-mono-num">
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

            {/* HD Original PDF Page Viewer */}
            <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm flex flex-col justify-between min-h-[34rem]">
              {activePage ? (
                <>
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-slate-100">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                        <span className="px-2.5 py-1 rounded-lg bg-[#0F2342] text-white font-mono-num">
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

                    {imageLoading ? (
                      <div className="h-[36rem] rounded-xl bg-slate-100 animate-pulse" />
                    ) : pageImageUrl ? (
                      <div className="rounded-xl border border-slate-200 overflow-auto bg-slate-50 shadow-inner p-2">
                        <img
                          src={pageImageUrl}
                          alt={`Page ${activePage.page_number}`}
                          style={{ width: `${zoomPct}%` }}
                          className="mx-auto h-auto object-contain rounded-lg transition-all duration-200"
                        />
                      </div>
                    ) : (
                      <p className="text-sm text-slate-500 text-center py-12">
                        {t("அசல் PDF பக்கம் கிடைக்கவில்லை.", "Original HD PDF page unavailable.")}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-6 mt-6 border-t border-slate-100">
                    <button
                      disabled={currentIdx === 0}
                      onClick={() => setCurrentIdx((i) => i - 1)}
                      className="card-3d inline-flex items-center gap-1 px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      {t("முந்தைய பக்கம்", "Prev Page")}
                    </button>
                    <span className="text-xs text-slate-500 font-mono-num">
                      {currentIdx + 1} / {pages.length}
                    </span>
                    <button
                      disabled={currentIdx >= pages.length - 1}
                      onClick={() => setCurrentIdx((i) => i + 1)}
                      className="btn-3d inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-[#0F2342] text-white text-sm font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      {t("அடுத்த பக்கம்", "Next Page")}
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </AppLayout>
  );
};
