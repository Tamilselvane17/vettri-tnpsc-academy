import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, Eye, FileText, Search, X } from "lucide-react";
import { apiRequest, fetchAuthorizedPdfBlobUrl } from "../api/client";
import { AppLayout } from "../components/Layout";
import { useLang } from "../context/LanguageContext";
import type { ChunkSearchHit, QuestionPaper, Textbook } from "../types";

export const DigitalLibraryPage: React.FC = () => {
  const { t } = useLang();
  const [textbooks, setTextbooks] = useState<Textbook[]>([]);
  const [papers, setPapers] = useState<QuestionPaper[]>([]);
  const [selectedClass, setSelectedClass] = useState<number | "all">("all");
  const [selectedChapter, setSelectedChapter] = useState<string>("all");
  const [selectedYear, setSelectedYear] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchHits, setSearchHits] = useState<ChunkSearchHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiRequest<Textbook[]>("/library/textbooks"),
      apiRequest<QuestionPaper[]>("/library/question-papers"),
    ])
      .then(([books, qps]) => {
        setTextbooks(books);
        setPapers(qps);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load library"))
      .finally(() => setLoading(false));
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim().length < 2) {
      setSearchHits(null);
      return;
    }
    setSearching(true);
    setError("");
    try {
      const params = new URLSearchParams({ q: searchQuery.trim() });
      if (selectedClass !== "all") params.set("standard_class", String(selectedClass));
      if (selectedChapter !== "all") params.set("chapter_id", selectedChapter);
      if (selectedYear !== "all") params.set("exam_year", selectedYear);
      const res = await apiRequest<{ hits: ChunkSearchHit[] }>(`/library/search?${params.toString()}`);
      setSearchHits(res.hits);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setSearching(false);
    }
  };

  const openPdfPreview = async (path: string, title: string) => {
    try {
      const blobUrl = await fetchAuthorizedPdfBlobUrl(path);
      setPreviewTitle(title);
      setPreviewUrl(blobUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to preview PDF");
    }
  };

  const closePreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
  };

  const filteredBooks = textbooks.filter(
    (b) => selectedClass === "all" || b.standard_class === selectedClass
  );
  const availableYears = Array.from(new Set(papers.map((p) => p.exam_year))).sort((a, b) => b - a);
  const filteredPapers = papers.filter(
    (p) => selectedYear === "all" || String(p.exam_year) === selectedYear
  );

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2342] flex items-center gap-2.5">
            <BookOpen className="w-6 h-6 text-teal-700" />
            {t("டிஜிட்டல் நூலகம்", "Digital Library")}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {t(
              "6 முதல் 10-ஆம் வகுப்பு தமிழ் பாடநூல்கள் மற்றும் முந்தைய ஆண்டு TNPSC வினாத்தாள்கள்",
              "6th–10th Standard Tamil Textbooks & Previous Years' TNPSC Question Papers"
            )}
          </p>
        </div>

        {/* Search & Filters */}
        <form
          onSubmit={handleSearch}
          className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col md:flex-row gap-3"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(
                "திருக்குறள், இலக்கணம், வேற்றுமை, புலவர் பெயர் தேடவும்...",
                "Search inside uploaded textbooks & question papers..."
              )}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-teal-600 focus:outline-none"
            />
          </div>

          <select
            value={selectedClass}
            onChange={(e) => {
              setSelectedClass(e.target.value === "all" ? "all" : Number(e.target.value));
              setSelectedChapter("all");
            }}
            className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="all">{t("அனைத்து வகுப்புகள் (6–10)", "All Classes (6–10)")}</option>
            {[6, 7, 8, 9, 10].map((cls) => (
              <option key={cls} value={cls}>
                {t(`${cls}-ஆம் வகுப்பு தமிழ்`, `Class ${cls} Tamil`)}
              </option>
            ))}
          </select>

          <select
            value={selectedChapter}
            onChange={(e) => setSelectedChapter(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white max-w-52"
          >
            <option value="all">{t("அனைத்து இயல்கள்", "All Chapters")}</option>
            {filteredBooks.flatMap((b) =>
              b.chapters.map((ch) => (
                <option key={ch.id} value={String(ch.id)}>
                  {b.standard_class}th · {ch.chapter_number}. {ch.title_ta}
                </option>
              ))
            )}
          </select>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="all">{t("அனைத்து ஆண்டுகள்", "All PYQ Years")}</option>
            {availableYears.map((yr) => (
              <option key={yr} value={String(yr)}>
                {yr}
              </option>
            ))}
          </select>

          <button
            type="submit"
            disabled={searching}
            className="px-5 py-2.5 rounded-xl bg-[#0F2342] text-white text-sm font-semibold hover:bg-[#16325C] cursor-pointer"
          >
            {searching ? t("தேடுகிறது...", "Searching...") : t("தேடு", "Search")}
          </button>
        </form>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {error}
          </div>
        )}

        {/* Search Results */}
        {searchHits !== null && (
          <div className="bg-white rounded-2xl border border-teal-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-[#0F2342] text-base">
                {t(`தேடல் முடிவுகள் (${searchHits.length})`, `Search Results (${searchHits.length})`)}
              </h2>
              <button
                onClick={() => {
                  setSearchHits(null);
                  setSearchQuery("");
                }}
                className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                {t("அழி", "Clear")}
              </button>
            </div>
            {searchHits.length === 0 ? (
              <p className="text-sm text-slate-500">
                {t("பொருத்தமான பாடப்பகுதிகள் கிடைக்கவில்லை.", "No matching excerpts found.")}
              </p>
            ) : (
              <div className="space-y-3">
                {searchHits.map((hit) => (
                  <Link
                    key={hit.chunk_id}
                    to={`/library/read/${hit.source_type}/${hit.document_id}?page=${hit.page_number}`}
                    className="block p-3.5 rounded-xl bg-[#FAF9F6] border border-slate-200 hover:border-teal-500 transition-colors"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs text-teal-800 font-semibold mb-1.5">
                      <span>{hit.document_title_ta}</span>
                      {hit.standard_class && <span>· {hit.standard_class}-ஆம் வகுப்பு</span>}
                      {hit.chapter_title_ta && <span>· {hit.chapter_title_ta}</span>}
                      {hit.exam_year && <span>· {hit.exam_year}</span>}
                      <span className="ml-auto bg-white px-2 py-0.5 rounded border border-slate-200">
                        {t(`பக்கம் ${hit.page_number} →`, `Page ${hit.page_number} →`)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 tamil-leading">{hit.snippet}...</p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Textbooks Grid */}
        <section className="space-y-3">
          <h2 className="font-bold text-[#0F2342] text-lg">
            {t("தமிழ் பாடநூல்கள் (6–10 வகுப்புகள்)", "Tamil Textbooks (Classes 6–10)")}
          </h2>
          {loading ? (
            <div className="h-32 bg-white rounded-2xl border border-slate-200 animate-pulse" />
          ) : filteredBooks.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
              {t("இன்னும் பாடநூல்கள் பதிவேற்றப்படவில்லை.", "No textbooks uploaded for this filter yet.")}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredBooks.map((book) => (
                <div key={book.id} className="card-3d bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-50 text-teal-800 border border-teal-200">
                        {book.standard_class}-ஆம் வகுப்பு
                      </span>
                      <span className="text-xs text-slate-500">
                        {book.total_pages} {t("பக்கங்கள்", "pages")}
                      </span>
                    </div>
                    <h3 className="font-bold text-[#0F2342] text-base">{book.title_ta}</h3>
                    {book.chapters.length > 0 && (
                      <div className="mt-3 space-y-1">
                        <p className="text-xs font-semibold text-slate-500">
                          {t(`கண்டறியப்பட்ட இயல்கள் (${book.chapters.length})`, `Chapters (${book.chapters.length})`)}
                        </p>
                        <ul className="text-xs text-slate-600 space-y-1 max-h-24 overflow-y-auto">
                          {book.chapters.map((ch) => (
                            <li key={ch.id} className="truncate">
                              <Link
                                to={`/library/read/textbook/${book.id}?page=${ch.start_page}`}
                                className="hover:text-teal-700 hover:underline"
                              >
                                {ch.chapter_number}. {ch.title_ta} ({ch.start_page}–{ch.end_page})
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                  <div className={`mt-4 grid gap-2 ${book.has_pdf_file ? "grid-cols-2" : "grid-cols-1"}`}>
                    <Link
                      to={`/library/read/textbook/${book.id}`}
                      className="btn-3d inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#0F2342] hover:bg-[#16325C] text-white text-xs sm:text-sm font-semibold transition-colors"
                    >
                      <BookOpen className="w-4 h-4" />
                      {t("நூலைப் படி", "Read Book")}
                    </Link>
                    {book.has_pdf_file && (
                      <button
                        onClick={() => openPdfPreview(`/library/textbooks/${book.id}/preview`, book.title_ta)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F2342] text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                        {t("PDF பார்வை", "PDF")}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Previous Year Question Papers */}
        <section className="space-y-3">
          <h2 className="font-bold text-[#0F2342] text-lg">
            {t("முந்தைய ஆண்டு TNPSC வினாத்தாள்கள்", "Previous Years' TNPSC Question Papers")}
          </h2>
          {filteredPapers.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
              {t("இன்னும் வினாத்தாள்கள் பதிவேற்றப்படவில்லை.", "No question papers uploaded yet.")}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredPapers.map((paper) => (
                <div key={paper.id} className="card-3d bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#0F2342]/10 text-[#0F2342]">
                        {paper.exam_name} · {paper.exam_year}
                      </span>
                      <span className="text-xs text-slate-500">
                        {paper.total_pages} {t("பக்கங்கள்", "pages")}
                      </span>
                    </div>
                    <h3 className="font-bold text-[#0F2342] text-base flex items-start gap-2">
                      <FileText className="w-4 h-4 text-teal-700 mt-1 shrink-0" />
                      <span>{paper.title_ta}</span>
                    </h3>
                  </div>
                  <div className={`mt-4 grid gap-2 ${paper.has_pdf_file ? "grid-cols-2" : "grid-cols-1"}`}>
                    <Link
                      to={`/library/read/question_paper/${paper.id}`}
                      className="btn-3d inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#0F2342] hover:bg-[#16325C] text-white text-xs sm:text-sm font-semibold transition-colors"
                    >
                      <BookOpen className="w-4 h-4" />
                      {t("வினாத்தாள் படி", "Read Paper")}
                    </Link>
                    {paper.has_pdf_file && (
                      <button
                        onClick={() => openPdfPreview(`/library/question-papers/${paper.id}/preview`, paper.title_ta)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F2342] text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                        {t("PDF பார்வை", "PDF")}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Controlled-Access PDF Preview Modal */}
      {previewUrl && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-5xl h-[85vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-[#0F2342] text-white">
              <h3 className="font-semibold text-sm sm:text-base truncate">{previewTitle}</h3>
              <button
                onClick={closePreview}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <iframe src={previewUrl} title={previewTitle} className="w-full flex-1 border-0" />
          </div>
        </div>
      )}
    </AppLayout>
  );
};
