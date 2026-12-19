import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  BrainCircuit,
  Check,
  CheckCheck,
  CheckCircle2,
  History,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { apiRequest } from "../api/client";
import { AppLayout } from "../components/Layout";
import { useLang } from "../context/LanguageContext";
import type { QuestionPaper, Textbook } from "../types";

interface QuestionOption {
  id?: number;
  option_label: string;
  option_text_ta: string;
  is_correct: boolean;
  display_order: number;
}

interface QuestionItem {
  id: number;
  question_text_ta: string;
  category: string;
  difficulty: string;
  question_format: string;
  correct_answer: string;
  explanation_ta: string;
  textbook_id: number | null;
  chapter_id: number | null;
  standard_class: number | null;
  page_number: number | null;
  is_ai_generated: boolean;
  verification_status: string;
  review_notes: string | null;
  reported_error_count: number;
  source_title_ta: string | null;
  chapter_title_ta: string | null;
  options: QuestionOption[];
}

interface ReportItem {
  id: number;
  question_id: number;
  reason_ta: string;
  status: string;
  created_at: string;
}

interface GenerationLogItem {
  id: number;
  category: string;
  difficulty: string;
  question_format: string;
  requested_count: number;
  generated_count: number;
  flagged_for_review_count: number;
  model_name: string;
  status: string;
  error_message: string | null;
  duration_ms: number | null;
  created_at: string;
}

export const AdminQuestionsPage: React.FC = () => {
  const { t } = useLang();
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [logs, setLogs] = useState<GenerationLogItem[]>([]);
  const [showLogs, setShowLogs] = useState(false);
  const [textbooks, setTextbooks] = useState<Textbook[]>([]);
  const [papers, setPapers] = useState<QuestionPaper[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [difficultyFilter, setDifficultyFilter] = useState("all");
  const [deduping, setDeduping] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [generating, setGenerating] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [editingQ, setEditingQ] = useState<QuestionItem | null>(null);

  const [genForm, setGenForm] = useState({
    sourceKind: "textbook" as "textbook" | "question_paper",
    textbook_id: "",
    chapter_id: "",
    question_paper_id: "",
    topic_query: "",
    category: "literature",
    difficulty: "medium",
    question_format: "mcq",
    count: 5,
  });

  const [manualForm, setManualForm] = useState({
    question_text_ta: "",
    category: "grammar",
    difficulty: "medium",
    question_format: "mcq",
    textbook_id: "",
    chapter_id: "",
    standard_class: 6,
    page_number: 1,
    correct_answer: "A",
    explanation_ta: "",
    optA: "",
    optB: "",
    optC: "",
    optD: "",
  });

  const loadAll = async () => {
    const params = new URLSearchParams({ limit: "200" });
    if (statusFilter !== "all") params.set("verification_status", statusFilter);
    if (difficultyFilter !== "all") params.set("difficulty", difficultyFilter);
    const qUrl = `/questions?${params.toString()}`;
    const [qs, reps, bks, pps, genLogs] = await Promise.all([
      apiRequest<QuestionItem[]>(qUrl),
      apiRequest<ReportItem[]>("/questions/reports/list"),
      apiRequest<Textbook[]>("/library/textbooks"),
      apiRequest<QuestionPaper[]>("/library/question-papers"),
      apiRequest<GenerationLogItem[]>("/questions/generation-logs"),
    ]);
    setQuestions(qs);
    setReports(reps);
    setTextbooks(bks);
    setPapers(pps);
    setLogs(genLogs);
  };

  useEffect(() => {
    loadAll().catch((e) => setError(e instanceof Error ? e.message : "Load failed"));
  }, [statusFilter, difficultyFilter]);

  const selectedGenBook = textbooks.find((b) => String(b.id) === genForm.textbook_id);
  const selectedManualBook = textbooks.find((b) => String(b.id) === manualForm.textbook_id);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMsg("");
    setGenerating(true);
    try {
      const levels = genForm.difficulty === "mixed" ? ["easy", "medium", "hard"] : [genForm.difficulty];
      let totalCreated = 0;
      const perLevelCount =
        genForm.difficulty === "mixed" ? Math.max(1, Math.ceil(genForm.count / 3)) : genForm.count;

      for (const level of levels) {
        const payload = {
          textbook_id:
            genForm.sourceKind === "textbook" && genForm.textbook_id
              ? Number(genForm.textbook_id)
              : null,
          chapter_id:
            genForm.sourceKind === "textbook" && genForm.chapter_id
              ? Number(genForm.chapter_id)
              : null,
          question_paper_id:
            genForm.sourceKind === "question_paper" && genForm.question_paper_id
              ? Number(genForm.question_paper_id)
              : null,
          topic_query: genForm.topic_query || null,
          category: genForm.category,
          difficulty: level,
          question_format: genForm.question_format,
          count: perLevelCount,
        };
        const res = await apiRequest<{ questions: QuestionItem[] }>("/questions/generate", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        totalCreated += res.questions.length;
      }
      setMsg(
        t(
          `${totalCreated} தனித்துவமான வினாக்கள் உருவாக்கப்பட்டு நிர்வாகி மதிப்பாய்வுக்கு அனுப்பப்பட்டன.`,
          `${totalCreated} unique grounded questions generated and staged for review.`
        )
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI generation failed");
    } finally {
      setGenerating(false);
    }
  };

  const handleManualCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await apiRequest("/questions", {
        method: "POST",
        body: JSON.stringify({
          question_text_ta: manualForm.question_text_ta,
          category: manualForm.category,
          difficulty: manualForm.difficulty,
          question_format: manualForm.question_format,
          textbook_id: manualForm.textbook_id ? Number(manualForm.textbook_id) : null,
          chapter_id: manualForm.chapter_id ? Number(manualForm.chapter_id) : null,
          standard_class: manualForm.standard_class,
          page_number: manualForm.page_number,
          correct_answer: manualForm.correct_answer,
          explanation_ta: manualForm.explanation_ta,
          publish_immediately: true,
          options: [
            { option_label: "A", option_text_ta: manualForm.optA, is_correct: manualForm.correct_answer === "A", display_order: 1 },
            { option_label: "B", option_text_ta: manualForm.optB, is_correct: manualForm.correct_answer === "B", display_order: 2 },
            { option_label: "C", option_text_ta: manualForm.optC, is_correct: manualForm.correct_answer === "C", display_order: 3 },
            { option_label: "D", option_text_ta: manualForm.optD, is_correct: manualForm.correct_answer === "D", display_order: 4 },
          ],
        }),
      });
      setShowManualModal(false);
      setManualForm({
        question_text_ta: "",
        category: "grammar",
        difficulty: "medium",
        question_format: "mcq",
        textbook_id: "",
        chapter_id: "",
        standard_class: 6,
        page_number: 1,
        correct_answer: "A",
        explanation_ta: "",
        optA: "",
        optB: "",
        optC: "",
        optD: "",
      });
      setMsg(t("புதிய வினா சேர்க்கப்பட்டு வெளியிடப்பட்டது.", "Question added and published."));
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create question");
    }
  };

  const handleReview = async (id: number, statusValue: "published" | "rejected" | "approved") => {
    setError("");
    try {
      await apiRequest(`/questions/${id}/review`, {
        method: "POST",
        body: JSON.stringify({ status: statusValue }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Review action failed");
    }
  };

  const handleBulkPublishPending = async () => {
    const pendingIds = questions
      .filter((q) => q.verification_status === "pending_review")
      .map((q) => q.id);
    if (pendingIds.length === 0) return;
    setError("");
    try {
      const res = await apiRequest<{ updated_count: number }>("/questions/bulk-review", {
        method: "POST",
        body: JSON.stringify({ question_ids: pendingIds, status: "published" }),
      });
      setMsg(t(`${res.updated_count} வினாக்கள் வெளியிடப்பட்டன.`, `${res.updated_count} questions published.`));
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bulk publish failed");
    }
  };

  const handleDeduplicate = async () => {
    setError("");
    setMsg("");
    setDeduping(true);
    try {
      const res = await apiRequest<{ kept_count: number; deleted_count: number; archived_count: number }>(
        "/questions/deduplicate",
        { method: "POST" }
      );
      setMsg(
        t(
          `நகல் சுத்திகரிப்பு முடிந்தது: ${res.deleted_count} நீக்கப்பட்டது, ${res.archived_count} நிறுத்தப்பட்டது (${res.kept_count} தனித்துவ வினாக்கள்).`,
          `Deduplicated: ${res.deleted_count} deleted, ${res.archived_count} archived (${res.kept_count} unique kept).`
        )
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Deduplication failed");
    } finally {
      setDeduping(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm(t("இந்த வினாவை நீக்கவா?", "Delete this question?"))) return;
    setError("");
    try {
      await apiRequest(`/questions/${id}`, { method: "DELETE" });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQ) return;
    setError("");
    try {
      const normalizedAns = editingQ.correct_answer.trim().toUpperCase();
      const updatedOptions =
        editingQ.options.length > 0
          ? editingQ.options.map((opt, idx) => ({
              option_label: opt.option_label,
              option_text_ta: opt.option_text_ta,
              is_correct: opt.option_label.trim().toUpperCase() === normalizedAns,
              display_order: opt.display_order || idx + 1,
            }))
          : undefined;

      await apiRequest(`/questions/${editingQ.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          question_text_ta: editingQ.question_text_ta,
          correct_answer: editingQ.correct_answer,
          explanation_ta: editingQ.explanation_ta,
          difficulty: editingQ.difficulty,
          category: editingQ.category,
          chapter_id: editingQ.chapter_id,
          page_number: editingQ.page_number,
          options: updatedOptions,
        }),
      });
      setEditingQ(null);
      setMsg(t("வினா திருத்தப்பட்டுச் சேமிக்கப்பட்டது.", "Question updated."));
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    }
  };

  const handleResolveReport = async (id: number, statusVal: "resolved" | "dismissed") => {
    setError("");
    try {
      await apiRequest(`/questions/reports/${id}/resolve`, {
        method: "POST",
        body: JSON.stringify({ status: statusVal }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Resolve report failed");
    }
  };

  const pendingCount = questions.filter((q) => q.verification_status === "pending_review").length;

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#0F2342] flex items-center gap-2.5">
              <BrainCircuit className="w-6 h-6 text-teal-700" />
              {t("AI வினா உருவாக்கி & வினா வங்கி", "AI Question Generator & Review")}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {t(
                "பாடநூல் ஆதாரங்களின் அடிப்படையில் AI வினாக்களை உருவாக்கி, சரிபார்த்து வெளியிடவும்.",
                "Generate source-grounded Tamil questions from uploaded PDFs and approve before publishing."
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowLogs(!showLogs)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
            >
              <History className="w-4 h-4 text-teal-700" />
              {t("AI பதிவுகள்", "AI Logs")} ({logs.length})
            </button>
            <button
              onClick={() => setShowManualModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2342] text-white text-sm font-semibold hover:bg-[#16325C] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {t("புதிய வினா சேர்", "Add Question Manually")}
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {msg && (
          <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-sm flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{msg}</span>
          </div>
        )}

        {/* AI Generation Logs Drawer */}
        {showLogs && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="font-bold text-[#0F2342] text-sm">
              {t("சமீபத்திய AI வினா உருவாக்கப் பதிவுகள்", "Recent AI Generation Logs")}
            </h2>
            {logs.length === 0 ? (
              <p className="text-xs text-slate-500">{t("பதிவுகள் இல்லை.", "No AI generation runs recorded yet.")}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 uppercase">
                    <tr>
                      <th className="px-3 py-2">ID</th>
                      <th className="px-3 py-2">{t("பிரிவு", "Category")}</th>
                      <th className="px-3 py-2">{t("மாதிரி", "Model")}</th>
                      <th className="px-3 py-2">{t("உருவாக்கியவை", "Generated")}</th>
                      <th className="px-3 py-2">{t("நிலை", "Status")}</th>
                      <th className="px-3 py-2">{t("நேரம்", "Duration")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.map((lg) => (
                      <tr key={lg.id}>
                        <td className="px-3 py-2">#{lg.id}</td>
                        <td className="px-3 py-2">{lg.category} · {lg.difficulty}</td>
                        <td className="px-3 py-2 font-mono">{lg.model_name}</td>
                        <td className="px-3 py-2">
                          {lg.generated_count}/{lg.requested_count} (flagged: {lg.flagged_for_review_count})
                        </td>
                        <td className="px-3 py-2">
                          <span className={`px-2 py-0.5 rounded font-semibold ${
                            lg.status === "completed" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                          }`}>
                            {lg.status}
                          </span>
                        </td>
                        <td className="px-3 py-2">{lg.duration_ms ? `${(lg.duration_ms / 1000).toFixed(1)}s` : "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* AI Question Generator Form */}
        <form onSubmit={handleGenerate} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <h2 className="font-bold text-[#0F2342] flex items-center gap-2 text-base">
            <Sparkles className="w-4 h-4 text-teal-600" />
            {t("ஆதார அடிப்படையிலான AI வினா உருவாக்கம் (RAG)", "Grounded AI Question Generation")}
          </h2>

          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {t("ஆதார வகை", "Source Type")}
              </label>
              <select
                value={genForm.sourceKind}
                onChange={(e) =>
                  setGenForm({
                    ...genForm,
                    sourceKind: e.target.value as "textbook" | "question_paper",
                    chapter_id: "",
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="textbook">{t("தமிழ் பாடநூல்", "Textbook")}</option>
                <option value="question_paper">{t("முந்தைய வினாத்தாள்", "Question Paper")}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {t("ஆவணம்", "Select Document")}
              </label>
              {genForm.sourceKind === "textbook" ? (
                <select
                  value={genForm.textbook_id}
                  onChange={(e) => setGenForm({ ...genForm, textbook_id: e.target.value, chapter_id: "" })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">{t("அனைத்து பாடநூல்கள்", "All Processed Textbooks")}</option>
                  {textbooks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.standard_class}th - {b.title_ta}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={genForm.question_paper_id}
                  onChange={(e) => setGenForm({ ...genForm, question_paper_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">{t("அனைத்து வினாத்தாள்கள்", "All Papers")}</option>
                  {papers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.exam_year} - {p.title_ta}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {t("இயல் (விருப்பம்)", "Chapter (Optional)")}
              </label>
              <select
                disabled={genForm.sourceKind !== "textbook" || !selectedGenBook}
                value={genForm.chapter_id}
                onChange={(e) => setGenForm({ ...genForm, chapter_id: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white disabled:bg-slate-50"
              >
                <option value="">{t("அனைத்து இயல்கள்", "All Chapters")}</option>
                {(selectedGenBook?.chapters || []).map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.chapter_number}. {ch.title_ta}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">{t("பிரிவு", "Category")}</label>
              <select
                value={genForm.category}
                onChange={(e) => setGenForm({ ...genForm, category: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="grammar">{t("இலக்கணம்", "Grammar")}</option>
                <option value="literature">{t("இலக்கியம்", "Literature")}</option>
                <option value="authors_works">{t("ஆசிரியர்கள் & நூல்கள்", "Authors & Works")}</option>
                <option value="tamil_history">{t("தமிழ் வரலாறு", "Tamil History")}</option>
                <option value="literary_concepts">{t("இலக்கியக் கோட்பாடுகள்", "Literary Concepts")}</option>
                <option value="vocabulary">{t("சொல்லகராதி", "Vocabulary")}</option>
                <option value="previous_year">{t("முந்தைய ஆண்டு", "Previous Year")}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">{t("கடினத்தன்மை & வடிவம்", "Difficulty & Format")}</label>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={genForm.difficulty}
                  onChange={(e) => setGenForm({ ...genForm, difficulty: e.target.value })}
                  className="px-2.5 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                >
                  <option value="mixed">Easy + Med + Hard</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
                <select
                  value={genForm.question_format}
                  onChange={(e) => setGenForm({ ...genForm, question_format: e.target.value })}
                  className="px-2.5 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                >
                  <option value="mcq">MCQ</option>
                  <option value="fill_blank">Fill Blank</option>
                  <option value="match_following">Match</option>
                  <option value="true_false">True/False</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={genForm.topic_query}
              onChange={(e) => setGenForm({ ...genForm, topic_query: e.target.value })}
              placeholder={t("குறிப்பிட்ட தலைப்பு (விருப்பம்): எ.கா. வேற்றுமை, திருக்குறள்", "Optional topic query (e.g. Thirukkural, Vetrumai)")}
              className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <input
              type="number"
              min={1}
              max={15}
              value={genForm.count}
              onChange={(e) => setGenForm({ ...genForm, count: Number(e.target.value) })}
              className="w-24 px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <button
              type="submit"
              disabled={generating}
              className="px-5 py-2.5 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
            >
              {generating ? t("உருவாக்குகிறது...", "Generating...") : t("AI வினா உருவாக்கு", "Generate Questions")}
            </button>
          </div>
        </form>

        {/* Review Queue */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-bold text-[#0F2342] text-base">
              {t(`வினா வங்கி (${questions.length})`, `Question Bank (${questions.length})`)}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={deduping}
                onClick={handleDeduplicate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deduping ? t("சரிபார்க்கிறது...", "Cleaning...") : t("நகல் வினாக்களை நீக்கு", "Remove Duplicates")}
              </button>
              {pendingCount > 0 && (
                <button
                  type="button"
                  onClick={handleBulkPublishPending}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  {t(`நிலுவை அனைத்தையும் வெளியிடு (${pendingCount})`, `Approve & Publish All (${pendingCount})`)}
                </button>
              )}
              <select
                value={difficultyFilter}
                onChange={(e) => setDifficultyFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              >
                <option value="all">{t("அனைத்து கடின நிலை", "All Difficulties")}</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              >
                <option value="all">{t("அனைத்து நிலைகள்", "All Statuses")}</option>
                <option value="pending_review">{t("மதிப்பாய்வுக்கு நிலுவை", "Pending Review")}</option>
                <option value="published">{t("வெளியிடப்பட்டது", "Published")}</option>
                <option value="rejected">{t("நிராகரிக்கப்பட்டது", "Rejected")}</option>
              </select>
            </div>
          </div>

          <div className="divide-y divide-slate-200">
            {questions.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                {t("வினாக்கள் எதுவும் இல்லை.", "No questions found.")}
              </p>
            ) : (
              questions.map((q) => (
                <div key={q.id} className="p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2 py-0.5 rounded bg-slate-100 font-semibold text-slate-700">
                      #{q.id} · {q.category} · {q.difficulty}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded font-semibold ${
                        q.verification_status === "published"
                          ? "bg-emerald-50 text-emerald-700"
                          : q.verification_status === "rejected"
                          ? "bg-rose-50 text-rose-700"
                          : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {q.verification_status}
                    </span>
                    {q.source_title_ta && (
                      <span className="text-teal-800 font-medium">
                        {q.source_title_ta}
                        {q.chapter_title_ta ? ` · ${q.chapter_title_ta}` : ""}
                        {q.page_number ? ` (ப. ${q.page_number})` : ""}
                      </span>
                    )}
                    {q.review_notes && <span className="text-amber-700">· {q.review_notes}</span>}
                  </div>

                  <p className="font-semibold text-[#0F2342] tamil-leading">{q.question_text_ta}</p>

                  {q.options.length > 0 && (
                    <div className="grid sm:grid-cols-2 gap-1.5 text-xs">
                      {q.options.map((opt) => (
                        <div
                          key={opt.option_label}
                          className={`px-3 py-1.5 rounded-lg border ${
                            opt.is_correct
                              ? "border-emerald-300 bg-emerald-50 text-emerald-900 font-semibold"
                              : "border-slate-200 text-slate-700"
                          }`}
                        >
                          {opt.option_label}. {opt.option_text_ta}
                        </div>
                      ))}
                    </div>
                  )}

                  <p className="text-xs text-slate-600 bg-[#FAF9F6] p-2.5 rounded-lg">
                    <strong>{t("விளக்கம்:", "Explanation:")}</strong> {q.explanation_ta}
                  </p>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {q.verification_status !== "published" && (
                      <button
                        onClick={() => handleReview(q.id, "published")}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {t("அங்கீகரி & வெளியிடு", "Approve & Publish")}
                      </button>
                    )}
                    {q.verification_status !== "rejected" && (
                      <button
                        onClick={() => handleReview(q.id, "rejected")}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-300 text-amber-800 text-xs font-semibold hover:bg-amber-50 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        {t("நிராகரி", "Reject")}
                      </button>
                    )}
                    <button
                      onClick={() => setEditingQ(q)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                    >
                      {t("திருத்து", "Edit")}
                    </button>
                    <button
                      onClick={() => handleDelete(q.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {t("நீக்கு", "Delete")}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Reported Errors */}
        {reports.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="font-bold text-[#0F2342] text-base">
              {t(`மாணவர்கள் தெரிவித்த பிழைகள் (${reports.length})`, `Reported Question Errors (${reports.length})`)}
            </h2>
            <div className="space-y-2">
              {reports.map((rep) => (
                <div key={rep.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <span className="font-semibold text-[#0F2342]">Question #{rep.question_id}</span>
                    <span className="ml-2 text-xs px-2 py-0.5 rounded bg-slate-100">{rep.status}</span>
                    <p className="text-slate-600 mt-1">{rep.reason_ta}</p>
                  </div>
                  {rep.status === "open" && (
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleResolveReport(rep.id, "resolved")}
                        className="px-3 py-1 rounded-lg bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        {t("தீர்க்கப்பட்டது", "Resolve")}
                      </button>
                      <button
                        onClick={() => handleResolveReport(rep.id, "dismissed")}
                        className="px-3 py-1 rounded-lg border border-slate-300 text-xs cursor-pointer"
                      >
                        {t("நிராகரி", "Dismiss")}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Manual Question Modal */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleManualCreate} className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#0F2342]">{t("புதிய வினா சேர்", "Add New Question")}</h3>
              <button type="button" onClick={() => setShowManualModal(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <textarea
              required
              rows={2}
              value={manualForm.question_text_ta}
              onChange={(e) => setManualForm({ ...manualForm, question_text_ta: e.target.value })}
              placeholder={t("வினாவைத் தமிழில் உள்ளிடவும்...", "Question in Tamil...")}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <select
                value={manualForm.category}
                onChange={(e) => setManualForm({ ...manualForm, category: e.target.value })}
                className="px-2.5 py-2 rounded-xl border border-slate-300 text-xs bg-white"
              >
                <option value="grammar">Grammar</option>
                <option value="literature">Literature</option>
                <option value="authors_works">Authors & Works</option>
                <option value="tamil_history">Tamil History</option>
                <option value="literary_concepts">Literary Concepts</option>
                <option value="vocabulary">Vocabulary</option>
                <option value="previous_year">Previous Year</option>
              </select>
              <select
                value={manualForm.difficulty}
                onChange={(e) => setManualForm({ ...manualForm, difficulty: e.target.value })}
                className="px-2.5 py-2 rounded-xl border border-slate-300 text-xs bg-white"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
              <select
                value={manualForm.standard_class}
                onChange={(e) => setManualForm({ ...manualForm, standard_class: Number(e.target.value) })}
                className="px-2.5 py-2 rounded-xl border border-slate-300 text-xs bg-white"
              >
                {[6, 7, 8, 9, 10].map((c) => (
                  <option key={c} value={c}>{c}th Std</option>
                ))}
              </select>
              <select
                value={manualForm.correct_answer}
                onChange={(e) => setManualForm({ ...manualForm, correct_answer: e.target.value })}
                className="px-2.5 py-2 rounded-xl border border-slate-300 text-xs bg-white"
              >
                <option value="A">Correct: A</option>
                <option value="B">Correct: B</option>
                <option value="C">Correct: C</option>
                <option value="D">Correct: D</option>
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={manualForm.textbook_id}
                onChange={(e) => {
                  const bk = textbooks.find((b) => String(b.id) === e.target.value);
                  setManualForm({
                    ...manualForm,
                    textbook_id: e.target.value,
                    chapter_id: "",
                    standard_class: bk ? bk.standard_class : manualForm.standard_class,
                  });
                }}
                className="px-2.5 py-2 rounded-xl border border-slate-300 text-xs bg-white"
              >
                <option value="">{t("பாடநூல் (விருப்பம்)", "Textbook (Optional)")}</option>
                {textbooks.map((b) => (
                  <option key={b.id} value={b.id}>{b.standard_class}th - {b.title_ta}</option>
                ))}
              </select>
              <select
                disabled={!selectedManualBook}
                value={manualForm.chapter_id}
                onChange={(e) => setManualForm({ ...manualForm, chapter_id: e.target.value })}
                className="px-2.5 py-2 rounded-xl border border-slate-300 text-xs bg-white disabled:bg-slate-50"
              >
                <option value="">{t("இயல் (விருப்பம்)", "Chapter (Optional)")}</option>
                {(selectedManualBook?.chapters || []).map((ch) => (
                  <option key={ch.id} value={ch.id}>{ch.chapter_number}. {ch.title_ta}</option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                value={manualForm.page_number}
                onChange={(e) => setManualForm({ ...manualForm, page_number: Number(e.target.value) })}
                placeholder={t("பக்க எண்", "Page No.")}
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Option A" value={manualForm.optA} onChange={(e) => setManualForm({ ...manualForm, optA: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
              <input required placeholder="Option B" value={manualForm.optB} onChange={(e) => setManualForm({ ...manualForm, optB: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
              <input required placeholder="Option C" value={manualForm.optC} onChange={(e) => setManualForm({ ...manualForm, optC: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
              <input required placeholder="Option D" value={manualForm.optD} onChange={(e) => setManualForm({ ...manualForm, optD: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <textarea
              required
              rows={2}
              value={manualForm.explanation_ta}
              onChange={(e) => setManualForm({ ...manualForm, explanation_ta: e.target.value })}
              placeholder={t("விரிவான தமிழ் விளக்கம்...", "Detailed Tamil explanation...")}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0F2342] text-white text-sm font-semibold cursor-pointer">
              {t("சேமி & வெளியிடு", "Save & Publish")}
            </button>
          </form>
        </div>
      )}

      {/* Edit Question Modal */}
      {editingQ && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleSaveEdit} className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#0F2342]">{t(`வினா #${editingQ.id} திருத்து`, `Edit Question #${editingQ.id}`)}</h3>
              <button type="button" onClick={() => setEditingQ(null)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <textarea
              required
              rows={3}
              value={editingQ.question_text_ta}
              onChange={(e) => setEditingQ({ ...editingQ, question_text_ta: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <select
                value={editingQ.category}
                onChange={(e) => setEditingQ({ ...editingQ, category: e.target.value })}
                className="px-2.5 py-2 rounded-xl border border-slate-300 text-xs bg-white"
              >
                <option value="grammar">Grammar</option>
                <option value="literature">Literature</option>
                <option value="authors_works">Authors & Works</option>
                <option value="tamil_history">Tamil History</option>
                <option value="literary_concepts">Literary Concepts</option>
                <option value="vocabulary">Vocabulary</option>
                <option value="previous_year">Previous Year</option>
              </select>
              <select
                value={editingQ.difficulty}
                onChange={(e) => setEditingQ({ ...editingQ, difficulty: e.target.value })}
                className="px-2.5 py-2 rounded-xl border border-slate-300 text-xs bg-white"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
              <input
                value={editingQ.correct_answer}
                onChange={(e) => setEditingQ({ ...editingQ, correct_answer: e.target.value })}
                placeholder="Correct (A/B/C/D)"
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="number"
                value={editingQ.page_number || ""}
                onChange={(e) =>
                  setEditingQ({ ...editingQ, page_number: e.target.value ? Number(e.target.value) : null })
                }
                placeholder="Page No."
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            {editingQ.options.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {editingQ.options.map((opt, idx) => (
                  <div key={opt.option_label} className="flex items-center gap-1.5">
                    <span className="text-xs font-bold w-5 text-slate-600">{opt.option_label}.</span>
                    <input
                      required
                      value={opt.option_text_ta}
                      onChange={(e) => {
                        const nextOpts = [...editingQ.options];
                        nextOpts[idx] = { ...opt, option_text_ta: e.target.value };
                        setEditingQ({ ...editingQ, options: nextOpts });
                      }}
                      className="flex-1 px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs"
                    />
                  </div>
                ))}
              </div>
            )}

            <textarea
              required
              rows={3}
              value={editingQ.explanation_ta}
              onChange={(e) => setEditingQ({ ...editingQ, explanation_ta: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-teal-700 text-white text-sm font-semibold cursor-pointer">
              {t("மாற்றங்களைச் சேமி", "Save Changes")}
            </button>
          </form>
        </div>
      )}
    </AppLayout>
  );
};
