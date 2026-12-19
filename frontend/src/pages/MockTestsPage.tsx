import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Award, ClipboardCheck, Clock, ExternalLink, Eye, EyeOff, FileText, History, Play, Plus, Sparkles, Star, Trash2, Volume2, X } from "lucide-react";
import { apiRequest } from "../api/client";
import { Tilt3DCard } from "../components/Interactive3D";
import { AppLayout } from "../components/Layout";
import { useAuth } from "../context/AuthContext";
import { useLang } from "../context/LanguageContext";
import type { Textbook } from "../types";

interface MockTestItem {
  id: number;
  title_ta: string;
  description_ta: string | null;
  test_category: string;
  standard_class: number | null;
  chapter_id: number | null;
  exam_year: number | null;
  total_questions: number;
  max_marks: number;
  duration_minutes: number;
  marks_per_question: number;
  negative_marks_per_wrong: number;
  difficulty_breakdown?: { easy: number; medium: number; hard: number };
  distribution_config?: {
    is_important?: boolean;
    pdf_url?: string;
    badge_ta?: string;
    badge_en?: string;
    source_pdf_title_ta?: string;
  } | null;
  is_published: boolean;
}

interface MockAttemptItem {
  attempt_id: number;
  mock_test_id: number;
  mock_test_title_ta: string;
  status: string;
  score: number;
  max_score: number;
  accuracy_pct: number;
  time_taken_seconds: number;
  started_at: string;
}

export const MockTestsPage: React.FC = () => {
  const { user } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();

  const [tests, setTests] = useState<MockTestItem[]>([]);
  const [attempts, setAttempts] = useState<MockAttemptItem[]>([]);
  const [textbooks, setTextbooks] = useState<Textbook[]>([]);
  const [category, setCategory] = useState("all");
  const [difficultyFilter, setDifficultyFilter] = useState("all");
  const [showCreate, setShowCreate] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    title_ta: "",
    description_ta: "",
    test_category: "custom",
    standard_class: "",
    chapter_id: "",
    exam_year: "",
    total_questions: 10,
    duration_minutes: 15,
    marks_per_question: 1.5,
    negative_marks_per_wrong: 0,
    difficulty: "all",
  });

  const categoryLabels: Record<string, string> = {
    all: t("அனைத்தும்", "All"),
    chapter: t("இயல் வாரியாக", "Chapter-wise"),
    class: t("வகுப்பு வாரியாக", "Class-wise"),
    previous_year: t("முந்தைய ஆண்டு", "Previous Year"),
    subject: t("பிரிவு வாரியாக", "Subject-wise"),
    full_length: t("முழு நீளத் தேர்வு", "Full Length"),
    custom: t("தனிப்பயன்", "Custom"),
  };

  const loadTests = async () => {
    const params = new URLSearchParams();
    if (category !== "all") params.set("test_category", category);
    if (difficultyFilter !== "all") params.set("difficulty", difficultyFilter);
    const qs = params.toString();
    const url = qs ? `/mock-tests?${qs}` : "/mock-tests";
    const [testList, attemptList] = await Promise.all([
      apiRequest<MockTestItem[]>(url),
      apiRequest<MockAttemptItem[]>("/mock-tests/attempts"),
    ]);
    setTests(testList);
    setAttempts(attemptList);
  };

  useEffect(() => {
    loadTests().catch((e) => setError(e instanceof Error ? e.message : "Load failed"));
  }, [category, difficultyFilter]);

  useEffect(() => {
    if (user?.role === "admin") {
      apiRequest<Textbook[]>("/library/textbooks").then(setTextbooks).catch(() => {});
    }
  }, [user?.role]);

  const handleStartTest = async (testId: number) => {
    setError("");
    try {
      const res = await apiRequest<{ attempt_id: number; expired_auto_submitted?: boolean }>(
        `/mock-tests/${testId}/start`,
        { method: "POST" }
      );
      if (res.expired_auto_submitted) {
        navigate(`/results/${res.attempt_id}`);
      } else {
        navigate(`/test/${testId}`, { state: { startPayload: res } });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start test");
    }
  };

  const handleCreateTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await apiRequest("/mock-tests", {
        method: "POST",
        body: JSON.stringify({
          title_ta: form.title_ta,
          description_ta: form.description_ta || null,
          test_category: form.test_category,
          standard_class: form.standard_class ? Number(form.standard_class) : null,
          chapter_id: form.chapter_id ? Number(form.chapter_id) : null,
          exam_year: form.exam_year ? Number(form.exam_year) : null,
          total_questions: form.total_questions,
          duration_minutes: form.duration_minutes,
          marks_per_question: form.marks_per_question,
          negative_marks_per_wrong: form.negative_marks_per_wrong,
          difficulty: form.difficulty === "all" ? null : form.difficulty,
          is_published: true,
        }),
      });
      setShowCreate(false);
      setForm({
        title_ta: "",
        description_ta: "",
        test_category: "custom",
        standard_class: "",
        chapter_id: "",
        exam_year: "",
        total_questions: 10,
        duration_minutes: 15,
        marks_per_question: 1.5,
        negative_marks_per_wrong: 0,
        difficulty: "all",
      });
      await loadTests();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create mock test");
    }
  };

  const handleTogglePublish = async (testId: number) => {
    setError("");
    try {
      await apiRequest(`/mock-tests/${testId}/toggle-publish`, { method: "PATCH" });
      await loadTests();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update publish status");
    }
  };

  const handleDeleteTest = async (testId: number) => {
    if (!window.confirm(t("இந்த மாதிரித் தேர்வை நீக்கவா?", "Delete this mock test?"))) return;
    setError("");
    try {
      await apiRequest(`/mock-tests/${testId}`, { method: "DELETE" });
      await loadTests();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete mock test");
    }
  };

  const IMPORTANT_PDF_ORDER: Record<string, number> = {
    "/pdfs/10th-tamil-units-1-to-3-hard-100.pdf": 1,
    "/pdfs/10th-tamil-units-4-to-6-hard-100.pdf": 2,
    "/pdfs/10th-tamil-units-7-to-9-hard-100.pdf": 3,
    "/pdfs/10th-tamil-full-group4-hard-100.pdf": 4,
  };

  const selectedBook = textbooks.find((b) => String(b.standard_class) === form.standard_class);
  const importantTests = tests
    .filter((test) => Boolean(test.distribution_config?.is_important))
    .sort((a, b) => {
      const orderA = IMPORTANT_PDF_ORDER[a.distribution_config?.pdf_url || ""] ?? 99;
      const orderB = IMPORTANT_PDF_ORDER[b.distribution_config?.pdf_url || ""] ?? 99;
      return orderA - orderB;
    });
  const regularTests = tests.filter((test) => !test.distribution_config?.is_important);

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#0F2342] flex items-center gap-2.5">
              <ClipboardCheck className="w-6 h-6 text-teal-700" />
              {t("மாதிரித் தேர்வு மையம்", "Mock Test Engine")}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {t("TNPSC தேர்வு முறையில் நேரக்கட்டுப்பாட்டுடன் கூடிய மாதிரித் தேர்வுகள்.", "Timed TNPSC exam simulator with configurable marking schemes.")}
            </p>
          </div>
          {user?.role === "admin" && (
            <button
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2342] text-white text-sm font-semibold hover:bg-[#16325C] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {t("புதிய மாதிரித் தேர்வு", "Create Mock Test")}
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {["all", "chapter", "class", "previous_year", "subject", "full_length", "custom"].map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                category === cat
                  ? "bg-[#0F2342] text-white"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              {categoryLabels[cat] || cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-600">{t("கடின நிலை:", "Difficulty:")}</span>
          {[
            { key: "all", label: t("அனைத்தும் (Easy + Medium + Hard)", "All (Easy + Medium + Hard)") },
            { key: "easy", label: t("எளிது (Easy)", "Easy") },
            { key: "medium", label: t("நடுத்தரம் (Medium)", "Medium") },
            { key: "hard", label: t("கடினம் (Hard)", "Hard") },
          ].map((d) => (
            <button
              key={d.key}
              type="button"
              onClick={() => setDifficultyFilter(d.key)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                difficultyFilter === d.key
                  ? "bg-teal-700 text-white"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {error}
          </div>
        )}

        {importantTests.length === 0 && (category !== "all" || difficultyFilter === "easy" || difficultyFilter === "medium") && (
          <div className="rounded-2xl bg-gradient-to-r from-[#4C1D95] to-[#9D174D] border-2 border-amber-300 px-5 py-3.5 text-white flex flex-wrap items-center justify-between gap-3 shadow-md">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold">
              <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                {t(
                  "4 முக்கிய 10-ஆம் வகுப்பு PDF கடினத் தேர்வுகள் (இயல் 1–3, இயல் 4–6, இயல் 7–9, முழுப் பாடம்) 'அனைத்தும்' & 'கடினம்' பிரிவுகளில் உள்ளன.",
                  "4 Important 10th Tamil PDF Hard Mock Tests (Units 1–3, Units 4–6, Units 7–9, Full Syllabus) are listed under All / Hard."
                )}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setCategory("all");
                setDifficultyFilter("all");
              }}
              className="px-3.5 py-1.5 rounded-xl bg-amber-300 hover:bg-amber-200 text-[#3B0764] text-xs font-extrabold cursor-pointer"
            >
              {t("முக்கியத் தேர்வுகளைக் காட்டு", "Show Important Tests")}
            </button>
          </div>
        )}

        {importantTests.length > 0 && (
          <section className="rounded-3xl bg-gradient-to-br from-[#4C1D95] via-[#6D28D9] to-[#9D174D] p-5 sm:p-6 border-2 border-amber-300 ring-4 ring-amber-400/20 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-300 text-[#3B0764] text-xs font-extrabold tracking-wide shadow-xs">
                  <Sparkles className="w-3.5 h-3.5" />
                  {t("முக்கிய வினாக்கள் · 2027 SPECIAL (IMPORTANT)", "IMPORTANT QUESTIONS · 2027 SPECIAL")}
                </span>
                <h2 className="text-xl font-bold text-white font-tamil-display mt-2 flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-300 shrink-0" />
                  {t(
                    "முக்கியக் கடின வினாத்தாள் தேர்வுகள் (10-ஆம் வகுப்பு தமிழ் PDF)",
                    "Important Hard PDF Mock Tests (10th Tamil)"
                  )}
                </h2>
                <p className="text-xs text-amber-100 mt-0.5">
                  {t(
                    "முக்கிய PDF வினாத்தாள்களிலிருந்து தொகுக்கப்பட்ட 100 கடின வினாத் தேர்வுகள் · தலா 100 மதிப்பெண்கள்.",
                    "100-question curated hard mock tests extracted from Important PDF papers · 100 Marks each."
                  )}
                </p>
              </div>
              <Link
                to="/important-pdfs"
                className="shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-300 hover:bg-amber-200 text-[#3B0764] text-xs font-extrabold shadow-sm transition-colors"
              >
                <FileText className="w-4 h-4" />
                {t("முக்கிய PDF-களைப் பார்", "Open Important PDFs")}
              </Link>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              {importantTests.map((test) => {
                const badgeText = t(
                  test.distribution_config?.badge_ta || "முக்கிய வினாக்கள்",
                  test.distribution_config?.badge_en || "Important Questions"
                );
                const pdfUrl = test.distribution_config?.pdf_url;
                return (
                  <div
                    key={test.id}
                    className="rounded-2xl bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7] to-[#FFEDD5] border-2 border-amber-300 p-5 text-[#3B0764] shadow-lg flex flex-col justify-between gap-4 hover:shadow-2xl transition-shadow"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#6D28D9] text-white shadow-xs">
                            <Star className="w-3 h-3 fill-amber-300 text-amber-300" />
                            {badgeText}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-300/70 text-[#3B0764] border border-amber-400">
                            {categoryLabels[test.test_category] || test.test_category}
                          </span>
                        </div>
                        {user?.role === "admin" && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleTogglePublish(test.id)}
                              title={test.is_published ? "Unpublish" : "Publish"}
                              className="p-1.5 rounded-lg bg-purple-100 hover:bg-purple-200 text-[#4C1D95] cursor-pointer"
                            >
                              {test.is_published ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTest(test.id)}
                              className="p-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      <h3 className="font-tamil-display font-extrabold text-lg text-[#3B0764] mt-3">{test.title_ta}</h3>
                      {test.description_ta && (
                        <p className="text-xs text-[#581C87]/85 mt-1 tamil-leading">{test.description_ta}</p>
                      )}

                      <div className="mt-3 flex flex-wrap gap-2 text-xs font-mono-num">
                        <span className="px-2.5 py-1 rounded-lg bg-white/80 border border-amber-300 text-[#4C1D95] font-bold">
                          {test.total_questions} {t("வினாக்கள்", "Qs")}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-white/80 border border-amber-300 text-[#4C1D95] font-bold">
                          {test.max_marks} {t("மதிப்பெண்", "Marks")}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-white/80 border border-amber-300 text-[#9D174D] font-bold inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {test.duration_minutes} {t("நிமிடம்", "mins")}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-rose-700 text-white font-bold">
                          Hard: {test.difficulty_breakdown?.hard ?? test.total_questions}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleStartTest(test.id)}
                        className="flex-1 min-w-[170px] inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#6D28D9] to-[#9D174D] hover:from-[#5B21B6] hover:to-[#831843] text-white text-sm font-extrabold shadow-md cursor-pointer transition-colors"
                      >
                        <Play className="w-4 h-4 fill-amber-300 text-amber-300" />
                        {t("முக்கியத் தேர்வைத் தொடங்கு", "Start Important Test")}
                      </button>
                      {pdfUrl && (
                        <a
                          href={pdfUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 rounded-xl bg-white hover:bg-amber-100 border-2 border-amber-400 text-[#4C1D95] text-xs font-extrabold transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          {t("PDF பார்", "View PDF")}
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {tests.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
            {t("இந்தப் பிரிவில் இன்னும் மாதிரித் தேர்வுகள் வெளியிடப்படவில்லை.", "No mock tests published in this category yet.")}
          </div>
        ) : regularTests.length > 0 ? (
          <div className="space-y-3">
            {importantTests.length === 0 && (category !== "all" || difficultyFilter === "easy" || difficultyFilter === "medium") && (
          <div className="rounded-2xl bg-gradient-to-r from-[#4C1D95] to-[#9D174D] border-2 border-amber-300 px-5 py-3.5 text-white flex flex-wrap items-center justify-between gap-3 shadow-md">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold">
              <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                {t(
                  "4 முக்கிய 10-ஆம் வகுப்பு PDF கடினத் தேர்வுகள் (இயல் 1–3, இயல் 4–6, இயல் 7–9, முழுப் பாடம்) 'அனைத்தும்' & 'கடினம்' பிரிவுகளில் உள்ளன.",
                  "4 Important 10th Tamil PDF Hard Mock Tests (Units 1–3, Units 4–6, Units 7–9, Full Syllabus) are listed under All / Hard."
                )}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setCategory("all");
                setDifficultyFilter("all");
              }}
              className="px-3.5 py-1.5 rounded-xl bg-amber-300 hover:bg-amber-200 text-[#3B0764] text-xs font-extrabold cursor-pointer"
            >
              {t("முக்கியத் தேர்வுகளைக் காட்டு", "Show Important Tests")}
            </button>
          </div>
        )}

        {importantTests.length > 0 && (
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 px-1">
                {t("பிற மாதிரித் தேர்வுகள்", "Regular Mock Tests")}
              </h2>
            )}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {regularTests.map((test) => (
              <Tilt3DCard
                key={test.id}
                intensity={6}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:shadow-md transition-shadow"
              >
                <div className="flex flex-col justify-between h-full">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-50 text-teal-800 border border-teal-200">
                          {categoryLabels[test.test_category] || test.test_category}
                        </span>
                        {test.max_marks < 16 && (
                          <span
                            title={t("16 மதிப்பெண்ணுக்குக் குறைவான தேர்வில் சரியான/தவறான விடை ஒலி உண்டு", "Answer sound effects enabled (< 16 marks)")}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200"
                          >
                            <Volume2 className="w-3 h-3" />
                            {t("ஒலி", "Sound")}
                          </span>
                        )}
                      </div>
                      {user?.role === "admin" && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleTogglePublish(test.id)}
                            title={test.is_published ? "Unpublish" : "Publish"}
                            className={`p-1.5 rounded-lg border text-xs cursor-pointer ${
                              test.is_published
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "border-slate-200 bg-slate-50 text-slate-500"
                            }`}
                          >
                            {test.is_published ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTest(test.id)}
                            className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                    <h3 className="font-tamil-display font-bold text-[#0F2342] text-base mt-2.5">{test.title_ta}</h3>
                    {test.description_ta && (
                      <p className="text-xs text-slate-500 mt-1 tamil-leading">{test.description_ta}</p>
                    )}
                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600 font-mono-num">
                      <span>{test.total_questions} {t("வினாக்கள்", "Questions")}</span>
                      <span>{test.max_marks} {t("மதிப்பெண்", "Marks")}</span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-teal-700" />
                        {test.duration_minutes} {t("நிமிடம்", "mins")}
                      </span>
                      <span>
                        -{test.negative_marks_per_wrong} {t("எதிர்மறை", "Neg.")}
                      </span>
                    </div>
                    {test.difficulty_breakdown && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
                          Easy: {test.difficulty_breakdown.easy}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800">
                          Med: {test.difficulty_breakdown.medium}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700">
                          Hard: {test.difficulty_breakdown.hard}
                        </span>
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => handleStartTest(test.id)}
                    className="btn-3d mt-5 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#0F2342] text-white text-sm font-semibold cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    {t("தேர்வைத் தொடங்கு", "Start Mock Test")}
                  </button>
                </div>
              </Tilt3DCard>
            ))}
            </div>
          </div>
        ) : null}

        {/* My Mock Test Attempts History */}
        {attempts.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
              <History className="w-4 h-4 text-teal-700" />
              <h2 className="font-bold text-[#0F2342] text-base">
                {t("என் மாதிரித் தேர்வு முயற்சிகள்", "My Mock Test History")}
              </h2>
            </div>
            <div className="divide-y divide-slate-100">
              {attempts.map((att) => (
                <div key={att.attempt_id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm">
                  <div>
                    <p className="font-semibold text-[#0F2342]">{att.mock_test_title_ta}</p>
                    <p className="text-xs text-slate-500">
                      {att.status === "in_progress"
                        ? t("நடைபெறுகிறது (தொடரலாம்)", "In Progress")
                        : `${att.score} / ${att.max_score} (${att.accuracy_pct}%) · ${att.time_taken_seconds}s`}
                    </p>
                  </div>
                  {att.status === "in_progress" ? (
                    <button
                      onClick={() => handleStartTest(att.mock_test_id)}
                      className="px-3.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 cursor-pointer"
                    >
                      {t("தொடர்", "Resume")}
                    </button>
                  ) : (
                    <Link
                      to={`/results/${att.attempt_id}`}
                      className="px-3.5 py-1.5 rounded-lg border border-teal-200 text-teal-800 text-xs font-semibold hover:bg-teal-50"
                    >
                      {t("முடிவைப் பார்", "View Result")}
                    </Link>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleCreateTest} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#0F2342]">{t("மாதிரித் தேர்வு கட்டமைப்பு", "Configure Mock Test")}</h3>
              <button type="button" onClick={() => setShowCreate(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <input
              required
              placeholder={t("தேர்வு தலைப்பு", "Mock test title in Tamil")}
              value={form.title_ta}
              onChange={(e) => setForm({ ...form, title_ta: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <input
              placeholder={t("சுருக்கமான விளக்கம் (விருப்பம்)", "Description (optional)")}
              value={form.description_ta}
              onChange={(e) => setForm({ ...form, description_ta: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">{t("வகை", "Category")}</label>
                <select
                  value={form.test_category}
                  onChange={(e) => setForm({ ...form, test_category: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="chapter">Chapter</option>
                  <option value="class">Class</option>
                  <option value="previous_year">Previous Year</option>
                  <option value="subject">Subject</option>
                  <option value="full_length">Full Length</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">{t("வகுப்பு (விருப்பம்)", "Class Filter")}</label>
                <select
                  value={form.standard_class}
                  onChange={(e) => setForm({ ...form, standard_class: e.target.value, chapter_id: "" })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">{t("அனைத்தும்", "Any")}</option>
                  {[6, 7, 8, 9, 10].map((c) => (
                    <option key={c} value={c}>{c}-ஆம் வகுப்பு</option>
                  ))}
                </select>
              </div>
              {selectedBook && selectedBook.chapters.length > 0 && (
                <div className="col-span-2">
                  <label className="block text-xs text-slate-600 mb-1">{t("இயல் (விருப்பம்)", "Chapter Filter")}</label>
                  <select
                    value={form.chapter_id}
                    onChange={(e) => setForm({ ...form, chapter_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="">{t("அனைத்து இயல்கள்", "All Chapters")}</option>
                    {selectedBook.chapters.map((ch) => (
                      <option key={ch.id} value={ch.id}>{ch.chapter_number}. {ch.title_ta}</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs text-slate-600 mb-1">Questions</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={form.total_questions}
                  onChange={(e) => setForm({ ...form, total_questions: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Duration (mins)</label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={form.duration_minutes}
                  onChange={(e) => setForm({ ...form, duration_minutes: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Marks / Question</label>
                <input
                  type="number"
                  step="0.25"
                  min="0.5"
                  value={form.marks_per_question}
                  onChange={(e) => setForm({ ...form, marks_per_question: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Negative Marks</label>
                <input
                  type="number"
                  step="0.25"
                  min="0"
                  value={form.negative_marks_per_wrong}
                  onChange={(e) => setForm({ ...form, negative_marks_per_wrong: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-slate-600 mb-1">{t("கடின நிலை", "Difficulty Mix")}</label>
                <select
                  value={form.difficulty}
                  onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="all">{t("சமநிலை (Easy + Medium + Hard)", "Balanced (Easy + Medium + Hard)")}</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-teal-700 text-white text-sm font-semibold cursor-pointer">
              {t("தேர்வை வெளியிடு", "Publish Mock Test")}
            </button>
          </form>
        </div>
      )}
    </AppLayout>
  );
};
