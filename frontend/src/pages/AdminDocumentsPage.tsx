import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Eye,
  FileText,
  FileUp,
  Plus,
  RefreshCw,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { apiRequest, fetchAuthorizedPdfBlobUrl, uploadWithProgress } from "../api/client";
import { ImportantHighlightBanner } from "../components/ImportantHighlightBanner";
import { AppLayout } from "../components/Layout";
import { useLang } from "../context/LanguageContext";
import type { QuestionPaper, Textbook, TextbookChapter } from "../types";

export const AdminDocumentsPage: React.FC = () => {
  const { t } = useLang();
  const [activeTab, setActiveTab] = useState<"textbooks" | "papers">("textbooks");
  const [textbooks, setTextbooks] = useState<Textbook[]>([]);
  const [papers, setPapers] = useState<QuestionPaper[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  // Drag-and-drop upload state
  const [dragging, setDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploading, setUploading] = useState(false);

  // Textbook form
  const [bookTitleTa, setBookTitleTa] = useState("");
  const [standardClass, setStandardClass] = useState(6);
  const [term, setTerm] = useState("Full Book");
  const [academicYear, setAcademicYear] = useState("2025-2026");

  // Question Paper form
  const [paperTitleTa, setPaperTitleTa] = useState("");
  const [examName, setExamName] = useState("TNPSC Group IV");
  const [examYear, setExamYear] = useState(2024);
  const [paperCode, setPaperCode] = useState("");
  const [isAuthorized, setIsAuthorized] = useState(true);

  // Preview & Chapter Modal
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState("");
  const [chapterBookId, setChapterBookId] = useState<number | null>(null);
  const [editingChapter, setEditingChapter] = useState<TextbookChapter | null>(null);
  const [processingKey, setProcessingKey] = useState<string | null>(null);
  const [chapterForm, setChapterForm] = useState({
    chapter_number: 1,
    title_ta: "",
    start_page: 1,
    end_page: 10,
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replaceBookId, setReplaceBookId] = useState<number | null>(null);

  const loadDocuments = async () => {
    try {
      const [books, qps] = await Promise.all([
        apiRequest<Textbook[]>("/library/textbooks"),
        apiRequest<QuestionPaper[]>("/library/question-papers"),
      ]);
      setTextbooks(books);
      setPapers(qps);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load documents");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDocuments();
  }, []);

  // Poll automatically when any document is still processing
  useEffect(() => {
    const hasPending =
      textbooks.some((b) => !["ready", "failed"].includes(b.processing_status)) ||
      papers.some((p) => !["ready", "failed"].includes(p.processing_status));
    if (!hasPending) return;
    const timer = setInterval(loadDocuments, 2500);
    return () => clearInterval(timer);
  }, [textbooks, papers]);

  const handleFileSelect = (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setError(t("PDF கோப்புகளை மட்டுமே பதிவேற்றவும்.", "Only .pdf files are allowed."));
      return;
    }
    setError("");
    setSelectedFile(file);
    if (activeTab === "textbooks" && !bookTitleTa) {
      setBookTitleTa(file.name.replace(/\.pdf$/i, ""));
    }
    if (activeTab === "papers" && !paperTitleTa) {
      setPaperTitleTa(file.name.replace(/\.pdf$/i, ""));
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setError(t("தயவுசெய்து ஒரு PDF கோப்பைத் தேர்ந்தெடுக்கவும்.", "Please choose a PDF file."));
      return;
    }
    setError("");
    setStatusMsg("");
    setUploading(true);
    setUploadProgress(0);

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("is_authorized", String(isAuthorized));
      formData.append("process_immediately", "true");

      if (activeTab === "textbooks") {
        formData.append("title_ta", bookTitleTa.trim());
        formData.append("standard_class", String(standardClass));
        formData.append("term", term);
        formData.append("academic_year", academicYear);
        await uploadWithProgress<Textbook>("/library/textbooks", formData, "POST", setUploadProgress);
        setBookTitleTa("");
      } else {
        formData.append("title_ta", paperTitleTa.trim());
        formData.append("exam_name", examName);
        formData.append("exam_year", String(examYear));
        if (paperCode) formData.append("paper_code", paperCode);
        await uploadWithProgress<QuestionPaper>("/library/question-papers", formData, "POST", setUploadProgress);
        setPaperTitleTa("");
        setPaperCode("");
      }

      setSelectedFile(null);
      setStatusMsg(
        t(
          "PDF வெற்றிகரமாக பதிவேற்றப்பட்டு உரைப் பிரித்தெடுத்தல் & Embeddings செயலாக்கம் தொடங்கப்பட்டுள்ளது.",
          "PDF uploaded and queued for extraction, chunking, and embedding."
        )
      );
      await loadDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleProcessNow = async (type: "textbooks" | "question-papers", id: number) => {
    setError("");
    const key = `${type}-${id}`;
    setProcessingKey(key);
    try {
      await apiRequest(`/library/${type}/${id}/process`, { method: "POST" });
      await loadDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Processing failed");
    } finally {
      setProcessingKey(null);
    }
  };

  const handleDelete = async (type: "textbooks" | "question-papers", id: number) => {
    if (!window.confirm(t("இந்த ஆவணத்தை நிரந்தரமாக நீக்கவா?", "Delete this document permanently?"))) return;
    try {
      await apiRequest(`/library/${type}/${id}`, { method: "DELETE" });
      await loadDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  };

  const handleExtractAndRemovePdf = async (bookId: number) => {
    if (
      !window.confirm(
        t(
          "உள்ளடக்கத்தை வினா உருவாக்கத்திற்குச் சேமித்துவிட்டு, PDF கோப்பை மட்டும் நீக்கவா?",
          "Extract content for question generation and delete ONLY the PDF file?"
        )
      )
    ) {
      return;
    }
    setError("");
    setStatusMsg("");
    setProcessingKey(`remove-pdf-${bookId}`);
    try {
      await apiRequest<Textbook>(`/library/textbooks/${bookId}/extract-and-remove-pdf`, {
        method: "POST",
      });
      setStatusMsg(
        t(
          "உள்ளடக்கம் பிரித்தெடுக்கப்பட்டு PDF கோப்பு மட்டும் பாதுகாப்பாக நீக்கப்பட்டது. வினா உருவாக்கம் வழக்கம் போல் செயல்படும்.",
          "Content extracted and PDF file removed. Question generation continues working normally."
        )
      );
      await loadDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setProcessingKey(null);
    }
  };

  const handleExtractAndRemoveAllPdfs = async () => {
    if (
      !window.confirm(
        t(
          "அனைத்து பாடநூல்களின் உள்ளடக்கத்தையும் பிரித்தெடுத்துவிட்டு PDF கோப்புகளை மட்டும் நீக்கவா?",
          "Extract content from all textbooks and remove ONLY the PDF files?"
        )
      )
    ) {
      return;
    }
    setError("");
    setStatusMsg("");
    setProcessingKey("remove-all-pdfs");
    try {
      const res = await apiRequest<{ removed_pdfs: number; total_chunks_kept: number }>(
        "/library/textbooks/extract-and-remove-all-pdfs",
        { method: "POST" }
      );
      setStatusMsg(
        t(
          `${res.removed_pdfs} PDF கோப்புகள் மட்டும் நீக்கப்பட்டன (${res.total_chunks_kept} உள்ளடக்கப் பகுதிகள் பாதுகாக்கப்பட்டன).`,
          `Removed ${res.removed_pdfs} PDF files while keeping ${res.total_chunks_kept} extracted content chunks.`
        )
      );
      await loadDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bulk PDF removal failed");
    } finally {
      setProcessingKey(null);
    }
  };

  const handleReplaceTextbook = async (file: File | undefined) => {
    if (!file || !replaceBookId) return;
    setUploading(true);
    setUploadProgress(0);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("process_immediately", "true");
      await uploadWithProgress<Textbook>(
        `/library/textbooks/${replaceBookId}/replace`,
        formData,
        "PUT",
        setUploadProgress
      );
      setStatusMsg(t("பாடநூல் கோப்பு மாற்றப்பட்டது.", "Textbook file replaced and re-queued."));
      await loadDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Replace failed");
    } finally {
      setUploading(false);
      setReplaceBookId(null);
    }
  };

  const handleAddChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chapterBookId) return;
    setError("");
    try {
      if (editingChapter) {
        await apiRequest(`/library/chapters/${editingChapter.id}`, {
          method: "PATCH",
          body: JSON.stringify(chapterForm),
        });
        setEditingChapter(null);
        setStatusMsg(t("இயல் புதுப்பிக்கப்பட்டது.", "Chapter updated."));
      } else {
        await apiRequest(`/library/textbooks/${chapterBookId}/chapters`, {
          method: "POST",
          body: JSON.stringify(chapterForm),
        });
        setStatusMsg(t("புதிய இயல் சேர்க்கப்பட்டது.", "Chapter added."));
      }
      setChapterForm({ chapter_number: 1, title_ta: "", start_page: 1, end_page: 10 });
      await loadDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save chapter");
    }
  };

  const handleDeleteChapter = async (chapterId: number) => {
    if (!window.confirm(t("இந்த இயலை நீக்கவா?", "Delete this chapter?"))) return;
    setError("");
    try {
      await apiRequest(`/library/chapters/${chapterId}`, { method: "DELETE" });
      await loadDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete chapter");
    }
  };

  const openPreview = async (path: string, title: string) => {
    try {
      const url = await fetchAuthorizedPdfBlobUrl(path);
      setPreviewTitle(title);
      setPreviewUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Preview failed");
    }
  };

  const statusBadge = (statusValue: string) => {
    const styles: Record<string, string> = {
      ready: "bg-emerald-50 text-emerald-700 border-emerald-200",
      failed: "bg-rose-50 text-rose-700 border-rose-200",
      uploaded: "bg-slate-100 text-slate-700 border-slate-200",
      extracting: "bg-amber-50 text-amber-700 border-amber-200",
      chunking: "bg-amber-50 text-amber-700 border-amber-200",
      embedding: "bg-teal-50 text-teal-700 border-teal-200",
    };
    return (
      <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${styles[statusValue] || styles.uploaded}`}>
        {statusValue}
      </span>
    );
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <ImportantHighlightBanner />

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#0F2342] flex items-center gap-2.5">
              <FileUp className="w-6 h-6 text-teal-700" />
              {t("நிர்வாகி ஆவண மேலாண்மை", "Admin Document Management")}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {t(
                "6–10 வகுப்பு தமிழ் பாடநூல்கள் மற்றும் கடந்த 10 ஆண்டு வினாத்தாள்களைப் பதிவேற்றி AI தேடலுக்குத் தயாராக்கவும்.",
                "Upload authorized 6th–10th Tamil textbooks & PYQ PDFs for OCR extraction, chunking, and vector indexing."
              )}
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 self-start">
            <button
              onClick={() => setActiveTab("textbooks")}
              className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer ${
                activeTab === "textbooks" ? "bg-[#0F2342] text-white" : "text-slate-600"
              }`}
            >
              {t("தமிழ் பாடநூல்கள்", "Textbooks (6–10)")}
            </button>
            <button
              onClick={() => setActiveTab("papers")}
              className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer ${
                activeTab === "papers" ? "bg-[#0F2342] text-white" : "text-slate-600"
              }`}
            >
              {t("முந்தைய வினாத்தாள்கள்", "Question Papers")}
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {statusMsg && (
          <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-sm flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* Drag & Drop Upload Form */}
        <form onSubmit={handleUploadSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFileSelect(e.dataTransfer.files?.[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-colors ${
              dragging ? "border-teal-600 bg-teal-50/50" : "border-slate-300 hover:border-teal-500"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => handleFileSelect(e.target.files?.[0])}
            />
            <UploadCloud className="w-10 h-10 text-teal-700 mx-auto mb-3" />
            {selectedFile ? (
              <div>
                <p className="font-semibold text-[#0F2342] text-sm">{selectedFile.name}</p>
                <p className="text-xs text-slate-500 mt-1">
                  {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                </p>
              </div>
            ) : (
              <div>
                <p className="font-semibold text-[#0F2342] text-sm">
                  {t("PDF கோப்பை இங்கே இழுத்து விடவும் அல்லது கிளிக் செய்யவும்", "Drag & drop a PDF file here, or click to browse")}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {t("அதிகபட்ச அளவு: 50MB · அங்கீகரிக்கப்பட்ட கல்வி ஆவணங்கள் மட்டுமே", "Max 50MB · Authorized educational documents only")}
                </p>
              </div>
            )}
          </div>

          {activeTab === "textbooks" ? (
            <div className="grid sm:grid-cols-5 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t("பாடநூல் தலைப்பு (தமிழில்)", "Textbook Title (Tamil)")}
                </label>
                <input
                  type="text"
                  required
                  value={bookTitleTa}
                  onChange={(e) => setBookTitleTa(e.target.value)}
                  placeholder="எ.கா: 6-ஆம் வகுப்பு தமிழ் பாடநூல்"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t("வகுப்பு", "Standard Class")}
                </label>
                <select
                  value={standardClass}
                  onChange={(e) => setStandardClass(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  {[6, 7, 8, 9, 10].map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}-ஆம் வகுப்பு
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t("பருவம்", "Term")}
                </label>
                <input
                  type="text"
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t("கல்வி ஆண்டு", "Academic Year")}
                </label>
                <input
                  type="text"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  placeholder="2025-2026"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
          ) : (
            <div className="grid sm:grid-cols-4 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t("வினாத்தாள் தலைப்பு", "Question Paper Title")}
                </label>
                <input
                  type="text"
                  required
                  value={paperTitleTa}
                  onChange={(e) => setPaperTitleTa(e.target.value)}
                  placeholder="எ.கா: TNPSC Group IV 2024 பொதுத் தமிழ்"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t("தேர்வு பெயர்", "Exam Name")}
                </label>
                <input
                  type="text"
                  required
                  value={examName}
                  onChange={(e) => setExamName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t("ஆண்டு", "Exam Year")}
                </label>
                <input
                  type="number"
                  min={2005}
                  max={2035}
                  required
                  value={examYear}
                  onChange={(e) => setExamYear(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
          )}

          <ImportantHighlightBanner />

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isAuthorized}
                onChange={(e) => setIsAuthorized(e.target.checked)}
                className="rounded border-slate-300 text-teal-700"
              />
              {t(
                "இந்த ஆவணத்தை விநியோகிக்கவும் கற்றலுக்குப் பயன்படுத்தவும் அதிகாரப்பூர்வ அனுமதி உள்ளது.",
                "I confirm this document is authorized for private educational storage & AI indexing."
              )}
            </label>

            <button
              type="submit"
              disabled={uploading || !selectedFile}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
            >
              <FileUp className="w-4 h-4" />
              {uploading
                ? `${t("பதிவேற்றுகிறது", "Uploading")} ${uploadProgress}%`
                : t("பதிவேற்றி செயலாக்கு", "Upload & Process PDF")}
            </button>
          </div>

          {uploading && (
            <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
              <div
                className="bg-teal-600 h-full transition-all duration-200"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          )}
        </form>

        {/* Hidden Replace File Input */}
        <input
          ref={replaceInputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => handleReplaceTextbook(e.target.files?.[0])}
        />

        {/* Document List */}
        {loading ? (
          <div className="h-40 bg-white rounded-2xl border border-slate-200 animate-pulse" />
        ) : activeTab === "textbooks" ? (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-[#0F2342] text-base flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-teal-700" />
                {t(`பதிவேற்றப்பட்ட பாடநூல்கள் (${textbooks.length})`, `Uploaded Textbooks (${textbooks.length})`)}
              </h2>
              {textbooks.some((b) => b.has_pdf_file) && (
                <button
                  type="button"
                  disabled={processingKey === "remove-all-pdfs"}
                  onClick={handleExtractAndRemoveAllPdfs}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {t(
                    "உள்ளடக்கத்தை எடுத்து PDF-களை மட்டும் நீக்கு",
                    "Extract & Remove All Textbook PDFs"
                  )}
                </button>
              )}
            </div>
            {textbooks.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                {t("இன்னும் பாடநூல்கள் இல்லை.", "No textbooks uploaded yet.")}
              </p>
            ) : (
              <div className="divide-y divide-slate-200">
                {textbooks.map((book) => (
                  <div key={book.id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#0F2342]/10 text-[#0F2342]">
                          {book.standard_class}-ஆம் வகுப்பு
                        </span>
                        {statusBadge(book.processing_status)}
                        <span className="text-xs text-slate-500">
                          {book.total_pages} {t("பக்கம்", "pages")} · {book.chunk_count} chunks · {book.chapters.length}{" "}
                          {t("இயல்கள்", "chapters")}
                        </span>
                      </div>
                      <p className="font-bold text-[#0F2342] text-sm sm:text-base">{book.title_ta}</p>
                      <p className="text-xs text-slate-500">{book.file_name}</p>
                      {book.processing_error && (
                        <p className="text-xs text-rose-600">{book.processing_error}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {book.has_pdf_file && (
                        <button
                          onClick={() => openPreview(`/library/textbooks/${book.id}/preview`, book.title_ta)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {t("பார்வை", "Preview")}
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setChapterBookId(book.id);
                          setEditingChapter(null);
                          setChapterForm({
                            chapter_number: book.chapters.length + 1,
                            title_ta: "",
                            start_page: 1,
                            end_page: Math.max(1, book.total_pages || 10),
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {t("இயல்கள்", "Chapters")} ({book.chapters.length})
                      </button>
                      <button
                        disabled={processingKey === `textbooks-${book.id}`}
                        onClick={() => handleProcessNow("textbooks", book.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-200 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${processingKey === `textbooks-${book.id}` ? "animate-spin" : ""}`} />
                        {t("மீண்டும் செயலாக்கு", "Re-process")}
                      </button>
                      <button
                        onClick={() => {
                          setReplaceBookId(book.id);
                          replaceInputRef.current?.click();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        {t("மாற்று", "Replace")}
                      </button>
                      {book.has_pdf_file && (
                        <button
                          disabled={processingKey === `remove-pdf-${book.id}`}
                          onClick={() => handleExtractAndRemovePdf(book.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {t("PDF மட்டும் நீக்கு", "Remove PDF Only")}
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete("textbooks", book.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {t("நீக்கு", "Delete")}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="font-bold text-[#0F2342] text-base flex items-center gap-2">
                <FileText className="w-4 h-4 text-teal-700" />
                {t(`பதிவேற்றப்பட்ட வினாத்தாள்கள் (${papers.length})`, `Uploaded Question Papers (${papers.length})`)}
              </h2>
            </div>
            {papers.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                {t("இன்னும் வினாத்தாள்கள் இல்லை.", "No question papers uploaded yet.")}
              </p>
            ) : (
              <div className="divide-y divide-slate-200">
                {papers.map((paper) => (
                  <div key={paper.id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#0F2342]/10 text-[#0F2342]">
                          {paper.exam_name} · {paper.exam_year}
                        </span>
                        {statusBadge(paper.processing_status)}
                        <span className="text-xs text-slate-500">
                          {paper.total_pages} {t("பக்கம்", "pages")} · {paper.chunk_count} chunks
                        </span>
                      </div>
                      <p className="font-bold text-[#0F2342] text-sm sm:text-base">{paper.title_ta}</p>
                      <p className="text-xs text-slate-500">{paper.file_name}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {paper.has_pdf_file && (
                        <button
                          onClick={() => openPreview(`/library/question-papers/${paper.id}/preview`, paper.title_ta)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {t("பார்வை", "Preview")}
                        </button>
                      )}
                      <button
                        disabled={processingKey === `question-papers-${paper.id}`}
                        onClick={() => handleProcessNow("question-papers", paper.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-200 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${processingKey === `question-papers-${paper.id}` ? "animate-spin" : ""}`} />
                        {t("மீண்டும் செயலாக்கு", "Re-process")}
                      </button>
                      <button
                        onClick={() => handleDelete("question-papers", paper.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {t("நீக்கு", "Delete")}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Chapter Management Modal */}
      {chapterBookId !== null && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#0F2342]">
                {editingChapter ? t("இயல் திருத்து", "Edit Chapter") : t("இயல்கள் மேலாண்மை", "Manage Textbook Chapters")}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setChapterBookId(null);
                  setEditingChapter(null);
                }}
                className="cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {(() => {
              const activeBook = textbooks.find((b) => b.id === chapterBookId);
              if (!activeBook || activeBook.chapters.length === 0) return null;
              return (
                <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {activeBook.chapters.map((ch) => (
                    <div key={ch.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0F2342] truncate">
                          {ch.chapter_number}. {ch.title_ta}
                        </p>
                        <p className="text-slate-500">
                          {t("பக்கம்", "Pages")} {ch.start_page}–{ch.end_page}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingChapter(ch);
                            setChapterForm({
                              chapter_number: ch.chapter_number,
                              title_ta: ch.title_ta,
                              start_page: ch.start_page,
                              end_page: ch.end_page,
                            });
                          }}
                          className="px-2 py-1 rounded border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          {t("திருத்து", "Edit")}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteChapter(ch.id)}
                          className="p-1 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}

            <form onSubmit={handleAddChapter} className="space-y-3 pt-2 border-t border-slate-100">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">{t("இயல் எண்", "No.")}</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={chapterForm.chapter_number}
                    onChange={(e) => setChapterForm({ ...chapterForm, chapter_number: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">{t("தொடக்க பக்கம்", "Start Page")}</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={chapterForm.start_page}
                    onChange={(e) => setChapterForm({ ...chapterForm, start_page: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">{t("முடிவு பக்கம்", "End Page")}</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={chapterForm.end_page}
                    onChange={(e) => setChapterForm({ ...chapterForm, end_page: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">{t("இயல் தலைப்பு", "Chapter Title")}</label>
                <input
                  type="text"
                  required
                  value={chapterForm.title_ta}
                  onChange={(e) => setChapterForm({ ...chapterForm, title_ta: e.target.value })}
                  placeholder="எ.கா: மொழி - இன்பத்தமிழ்"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="flex gap-2">
                {editingChapter && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingChapter(null);
                      setChapterForm({ chapter_number: 1, title_ta: "", start_page: 1, end_page: 10 });
                    }}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
                  >
                    {t("ரத்து", "Cancel")}
                  </button>
                )}
                <button type="submit" className="flex-1 py-2.5 rounded-xl bg-[#0F2342] text-white text-sm font-semibold cursor-pointer">
                  {editingChapter ? t("இயலைப் புதுப்பி", "Update Chapter") : t("புதிய இயல் சேர்", "Add Chapter")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PDF Preview Modal */}
      {previewUrl && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-5xl h-[85vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-[#0F2342] text-white">
              <h3 className="font-semibold text-sm truncate">{previewTitle}</h3>
              <button
                onClick={() => {
                  URL.revokeObjectURL(previewUrl);
                  setPreviewUrl(null);
                }}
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
