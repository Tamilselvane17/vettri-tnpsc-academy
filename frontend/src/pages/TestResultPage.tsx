import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertCircle, Bookmark, CheckCircle2, Flag, Trophy, X, XCircle } from "lucide-react";
import { apiRequest } from "../api/client";
import { AppLayout } from "../components/Layout";
import { useLang } from "../context/LanguageContext";

interface ResultData {
  attempt_id: number;
  mock_test_title_ta: string;
  status: string;
  score: number;
  max_score: number;
  accuracy_pct: number;
  correct_count: number;
  incorrect_count: number;
  unanswered_count: number;
  time_taken_seconds: number;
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

export const TestResultPage: React.FC = () => {
  const { attemptId } = useParams();
  const { t } = useLang();
  const [result, setResult] = useState<ResultData | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [reportQId, setReportQId] = useState<number | null>(null);
  const [reportReason, setReportReason] = useState("");

  useEffect(() => {
    if (attemptId) {
      apiRequest<ResultData>(`/mock-tests/attempts/${attemptId}/result`)
        .then(setResult)
        .catch((err) => setError(err instanceof Error ? err.message : "Failed to load results"));
    }
  }, [attemptId]);

  const bookmarkQuestion = async (questionId: number) => {
    setError("");
    try {
      await apiRequest("/revision/bookmarks", {
        method: "POST",
        body: JSON.stringify({ question_id: questionId, is_difficult: true }),
      });
      setToast(t("வினா திருப்புதல் மையத்தில் சேமிக்கப்பட்டது!", "Saved to Revision Centre!"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bookmark failed");
    }
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportQId || reportReason.trim().length < 5) return;
    setError("");
    try {
      await apiRequest(`/questions/${reportQId}/report`, {
        method: "POST",
        body: JSON.stringify({ reason_ta: reportReason.trim() }),
      });
      setReportQId(null);
      setReportReason("");
      setToast(t("புகார் நிர்வாகிக்கு அனுப்பப்பட்டது.", "Error reported to Admin."));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Report failed");
    }
  };

  return (
    <AppLayout>
      {error && (
        <div className="mb-4 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {toast && (
        <div className="mb-4 p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-sm flex items-center justify-between">
          <span>{toast}</span>
          <button onClick={() => setToast("")} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {!result ? (
        !error ? <div className="h-40 bg-white rounded-2xl border border-slate-200 animate-pulse" /> : null
      ) : (
        <div className="space-y-6">
          <div className="bg-[#0F2342] text-white rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <p className="text-teal-300 text-xs font-semibold uppercase">{result.status}</p>
              <h1 className="text-2xl font-bold mt-1">{result.mock_test_title_ta}</h1>
            </div>
            <div className="flex items-center gap-3 bg-white/10 px-5 py-3 rounded-2xl">
              <Trophy className="w-7 h-7 text-amber-400" />
              <div>
                <p className="text-xs text-slate-300">{t("மதிப்பெண்", "Score")}</p>
                <p className="text-xl font-bold">
                  {result.score} / {result.max_score}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-white rounded-2xl border border-slate-200 p-5 text-center">
            <div>
              <p className="text-xs text-slate-500">{t("சரியானவை", "Correct")}</p>
              <p className="text-2xl font-bold text-emerald-700">{result.correct_count}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{t("தவறானவை", "Incorrect")}</p>
              <p className="text-2xl font-bold text-rose-600">{result.incorrect_count}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{t("துல்லியம்", "Accuracy")}</p>
              <p className="text-2xl font-bold text-teal-700">{result.accuracy_pct}%</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{t("நேரம்", "Time Taken")}</p>
              <p className="text-2xl font-bold text-[#0F2342]">{result.time_taken_seconds}s</p>
            </div>
          </div>

          <div className="space-y-3">
            {result.review.map((item, idx) => (
              <div key={item.question_id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold text-[#0F2342] tamil-leading">
                    {idx + 1}. {item.question_text_ta}
                  </p>
                  {item.is_correct ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  ) : (
                    <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span>
                    {t("உங்கள் பதில்:", "Selected:")} <strong>{item.selected_answer || "-"}</strong>
                  </span>
                  <span>·</span>
                  <span className="text-emerald-700">
                    {t("சரியான பதில்:", "Correct:")} <strong>{item.correct_answer}</strong>
                  </span>
                  {(item.standard_class || item.chapter_title_ta || item.page_number) && (
                    <span className="ml-auto text-teal-800 bg-teal-50 px-2 py-0.5 rounded">
                      {item.standard_class ? `${item.standard_class}th` : ""}
                      {item.chapter_title_ta ? ` · ${item.chapter_title_ta}` : ""}
                      {item.page_number ? ` · ப.${item.page_number}` : ""}
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-700 bg-[#FAF9F6] p-3 rounded-xl tamil-leading">
                  {item.explanation_ta}
                </p>
                <div className="flex items-center gap-4 pt-1">
                  <button
                    onClick={() => bookmarkQuestion(item.question_id)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    {t("சேமி / கடினம் எனக் குறி", "Bookmark")}
                  </button>
                  <button
                    onClick={() => {
                      setReportQId(item.question_id);
                      setReportReason("");
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-700 cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    {t("பிழை தெரிவி", "Report Error")}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <Link
            to="/mock-tests"
            className="inline-block px-5 py-2.5 rounded-xl bg-[#0F2342] text-white text-sm font-semibold"
          >
            {t("மாதிரித் தேர்வுகளுக்குத் திரும்பு", "Back to Mock Tests")}
          </Link>
        </div>
      )}

      {reportQId !== null && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form onSubmit={submitReport} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#0F2342]">{t("வினா பிழை தெரிவி", "Report Question Error")}</h3>
              <button type="button" onClick={() => setReportQId(null)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <textarea
              required
              minLength={5}
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder={t("பிழை விவரத்தைத் தமிழில் குறிப்பிடவும்...", "Describe the issue (min 5 chars)...")}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0F2342] text-white text-sm font-semibold cursor-pointer">
              {t("புகாரை அனுப்பு", "Submit Report")}
            </button>
          </form>
        </div>
      )}
    </AppLayout>
  );
};
