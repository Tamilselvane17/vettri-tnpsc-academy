import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Bookmark,
  CheckCircle2,
  Clock,
  Flag,
  Play,
  Sparkles,
  XCircle,
} from "lucide-react";
import { apiRequest } from "../api/client";
import { AppLayout } from "../components/Layout";
import { useLang } from "../context/LanguageContext";
import type { Textbook } from "../types";

interface PracticeQuestion {
  id: number;
  question_text_ta: string;
  category: string;
  difficulty: string;
  standard_class: number | null;
  page_number: number | null;
  options: Array<{ id: number; option_label: string; option_text_ta: string }>;
}

interface PracticeResult {
  session_id: number;
  total_questions: number;
  correct_answers: number;
  incorrect_answers: number;
  accuracy_pct: number;
  time_taken_seconds: number;
  points_earned: number;
  review: Array<{
    question_id: number;
    question_text_ta: string;
    selected_answer: string | null;
    correct_answer: string;
    is_correct: boolean;
    explanation_ta: string;
    standard_class: number | null;
    chapter_title_ta: string | null;
    page_number: number | null;
  }>;
}

export const DailyPracticePage: React.FC = () => {
  const { t } = useLang();
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState("daily_10");
  const [standardClass, setStandardClass] = useState<string>("all");
  const [textbooks, setTextbooks] = useState<Textbook[]>([]);
  const [selectedChapterId, setSelectedChapterId] = useState<string>(
    searchParams.get("chapter_id") || ""
  );
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [startedAt, setStartedAt] = useState<number>(0);
  const [result, setResult] = useState<PracticeResult | null>(null);
  const [history, setHistory] = useState<Array<{ id: number; mode: string; accuracy_pct: number; total_questions: number; correct_count: number }>>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const loadHistory = () => {
    apiRequest<typeof history>("/practice/history").then(setHistory).catch(() => {});
  };

  useEffect(() => {
    loadHistory();
    apiRequest<Textbook[]>("/library/textbooks").then(setTextbooks).catch(() => {});
  }, []);

  const startPractice = async (selectedMode: string, chapterOverride?: number) => {
    setError("");
    setResult(null);
    setLoading(true);
    try {
      const chId =
        chapterOverride ??
        (selectedMode === "chapter" && selectedChapterId ? Number(selectedChapterId) : null);
      const res = await apiRequest<{ session_id: number; questions: PracticeQuestion[] }>(
        "/practice/start",
        {
          method: "POST",
          body: JSON.stringify({
            mode: selectedMode,
            chapter_id: chId,
            standard_class: standardClass === "all" ? null : Number(standardClass),
          }),
        }
      );
      setMode(selectedMode);
      setSessionId(res.session_id);
      setQuestions(res.questions);
      setAnswers({});
      setStartedAt(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start practice");
    } finally {
      setLoading(false);
    }
  };

  const submitPractice = async () => {
    if (!sessionId) return;
    setLoading(true);
    try {
      const elapsed = Math.max(5, Math.round((Date.now() - startedAt) / 1000));
      const res = await apiRequest<PracticeResult>(`/practice/${sessionId}/submit`, {
        method: "POST",
        body: JSON.stringify({
          time_taken_seconds: elapsed,
          answers: questions.map((q) => ({
            question_id: q.id,
            selected_answer: answers[q.id] || "",
            time_spent_seconds: Math.max(1, Math.round(elapsed / questions.length)),
          })),
        }),
      });
      setResult(res);
      setSessionId(null);
      setQuestions([]);
      loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submit failed");
    } finally {
      setLoading(false);
    }
  };

  const bookmarkQuestion = async (questionId: number) => {
    await apiRequest("/revision/bookmarks", {
      method: "POST",
      body: JSON.stringify({ question_id: questionId, is_difficult: true }),
    });
    alert(t("வினா திருப்புதல் மையத்தில் சேமிக்கப்பட்டது!", "Saved to Revision Centre!"));
  };

  const reportQuestion = async (questionId: number) => {
    const reason = window.prompt(t("பிழை விவரத்தைத் தமிழில் குறிப்பிடவும்:", "Describe the issue:"));
    if (!reason || reason.trim().length < 5) return;
    await apiRequest(`/questions/${questionId}/report`, {
      method: "POST",
      body: JSON.stringify({ reason_ta: reason.trim() }),
    });
    alert(t("புகார் நிர்வாகிக்கு அனுப்பப்பட்டது.", "Error reported to Admin."));
  };

  const modes = [
    { key: "daily_10", title: t("தினசரி 10-வினா சவால்", "Daily 10-Question Challenge") },
    { key: "daily_20", title: t("தினசரி 20-வினா சவால்", "Daily 20-Question Challenge") },
    { key: "random", title: t("சீரற்ற பயிற்சி", "Random Practice") },
    { key: "weak_topic", title: t("பலவீனமான பகுதி பயிற்சி", "Weak-Topic Practice") },
    { key: "previous_year", title: t("முந்தைய ஆண்டு வினாக்கள்", "Previous-Year Practice") },
  ];

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2342] flex items-center gap-2.5">
            <Sparkles className="w-6 h-6 text-teal-700" />
            {t("தினசரி பயிற்சி மையம்", "Daily Practice System")}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {t("உங்கள் வேகத்தையும் துல்லியத்தையும் மேம்படுத்த தினசரி பயிற்சி செய்யுங்கள்.", "Practice daily challenges, weak topics, and previous-year questions.")}
          </p>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {error}
          </div>
        )}

        {/* Mode Selector */}
        {!sessionId && !result && (
          <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-medium text-slate-700">{t("வகுப்பு & இயல்:", "Class & Chapter:")}</span>
                <select
                  value={standardClass}
                  onChange={(e) => setStandardClass(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="all">{t("அனைத்து வகுப்புகள்", "All Classes")}</option>
                  {[6, 7, 8, 9, 10].map((c) => (
                    <option key={c} value={c}>{c}-ஆம் வகுப்பு</option>
                  ))}
                </select>
                <select
                  value={selectedChapterId}
                  onChange={(e) => setSelectedChapterId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white max-w-64"
                >
                  <option value="">{t("இயல் வாரியான பயிற்சிக்குத் தேர்...", "Pick chapter for chapter practice...")}</option>
                  {textbooks.flatMap((b) =>
                    b.chapters.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {b.standard_class}th · {ch.chapter_number}. {ch.title_ta}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <button
                type="button"
                disabled={!selectedChapterId || loading}
                onClick={() => startPractice("chapter", Number(selectedChapterId))}
                className="px-4 py-2 rounded-xl bg-[#0F2342] text-white text-xs sm:text-sm font-semibold disabled:opacity-40 cursor-pointer"
              >
                {t("இயல் பயிற்சி தொடங்கு", "Start Chapter Practice")}
              </button>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {modes.map((m) => (
                <button
                  key={m.key}
                  disabled={loading}
                  onClick={() => startPractice(m.key)}
                  className="bg-white rounded-2xl border border-slate-200 p-5 text-left hover:border-teal-600 hover:shadow-md transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center group-hover:bg-teal-700 group-hover:text-white transition-colors">
                      <Play className="w-4 h-4" />
                    </span>
                    <span className="text-xs font-semibold text-teal-700">{t("தொடங்கு →", "Start →")}</span>
                  </div>
                  <h3 className="font-bold text-[#0F2342] text-base">{m.title}</h3>
                </button>
              ))}
            </div>

            {history.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5">
                <h2 className="font-bold text-[#0F2342] text-base mb-3">{t("சமீபத்திய பயிற்சிகள்", "Recent Practice History")}</h2>
                <div className="divide-y divide-slate-100">
                  {history.slice(0, 6).map((h) => (
                    <div key={h.id} className="py-2 flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-700">{h.mode}</span>
                      <span className="text-teal-700 font-semibold">
                        {h.correct_count}/{h.total_questions} ({h.accuracy_pct}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Active Practice Quiz */}
        {sessionId && questions.length > 0 && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between sticky top-2 z-10 shadow-xs">
              <span className="font-bold text-[#0F2342] text-sm">
                {mode} · {Object.keys(answers).length} / {questions.length} {t("பதிலளிக்கப்பட்டது", "answered")}
              </span>
              <button
                onClick={submitPractice}
                disabled={loading}
                className="px-5 py-2 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 cursor-pointer"
              >
                {t("பயிற்சியைச் சமர்ப்பி", "Submit Practice")}
              </button>
            </div>

            {questions.map((q, idx) => (
              <div key={q.id} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xs">
                <p className="font-bold text-[#0F2342] tamil-leading">
                  {idx + 1}. {q.question_text_ta}
                </p>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {q.options.map((opt) => {
                    const selected = answers[q.id] === opt.option_label;
                    return (
                      <button
                        key={opt.option_label}
                        type="button"
                        onClick={() => setAnswers({ ...answers, [q.id]: opt.option_label })}
                        className={`p-3 rounded-xl border text-left text-sm transition-colors cursor-pointer ${
                          selected
                            ? "border-[#0F2342] bg-[#0F2342] text-white font-semibold"
                            : "border-slate-200 hover:bg-slate-50 text-slate-800"
                        }`}
                      >
                        <span className="font-bold mr-2">{opt.option_label}.</span>
                        {opt.option_text_ta}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Practice Results */}
        {result && (
          <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 grid grid-cols-2 sm:grid-cols-5 gap-4 text-center">
              <div>
                <p className="text-xs text-slate-500">{t("மொத்த வினாக்கள்", "Total")}</p>
                <p className="text-2xl font-bold text-[#0F2342]">{result.total_questions}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">{t("சரி", "Correct")}</p>
                <p className="text-2xl font-bold text-emerald-700">{result.correct_answers}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">{t("தவறு", "Incorrect")}</p>
                <p className="text-2xl font-bold text-rose-600">{result.incorrect_answers}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">{t("துல்லியம்", "Accuracy")}</p>
                <p className="text-2xl font-bold text-teal-700">{result.accuracy_pct}%</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">{t("நேரம் & புள்ளிகள்", "Time & Points")}</p>
                <p className="text-lg font-bold text-[#0F2342] flex items-center justify-center gap-1 mt-1">
                  <Clock className="w-4 h-4 text-teal-600" />
                  {result.time_taken_seconds}s · +{result.points_earned}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {result.review.map((item, idx) => (
                <div key={item.question_id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-bold text-[#0F2342] tamil-leading">
                      {idx + 1}. {item.question_text_ta}
                    </p>
                    {item.is_correct ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs">
                    <span className="text-slate-500">{t("உங்கள் பதில்:", "Your answer:")}</span>{" "}
                    <strong>{item.selected_answer || "-"}</strong> ·{" "}
                    <span className="text-emerald-700">
                      {t("சரியான பதில்:", "Correct:")} <strong>{item.correct_answer}</strong>
                    </span>
                  </p>
                  <p className="text-sm text-slate-700 bg-[#FAF9F6] p-3 rounded-xl tamil-leading">
                    {item.explanation_ta}
                  </p>
                  <div className="flex items-center gap-3 pt-1">
                    <button
                      onClick={() => bookmarkQuestion(item.question_id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                      {t("சேமி / கடினம் எனக் குறி", "Bookmark")}
                    </button>
                    <button
                      onClick={() => reportQuestion(item.question_id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-700 cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      {t("பிழை தெரிவி", "Report Error")}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <button
              onClick={() => setResult(null)}
              className="px-5 py-2.5 rounded-xl bg-[#0F2342] text-white text-sm font-semibold cursor-pointer"
            >
              {t("மற்றொரு பயிற்சி செய்", "Start Another Session")}
            </button>
          </div>
        )}
      </div>
    </AppLayout>
  );
};
