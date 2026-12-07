import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle2, Trophy, XCircle } from "lucide-react";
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

  useEffect(() => {
    if (attemptId) {
      apiRequest<ResultData>(`/mock-tests/attempts/${attemptId}/result`).then(setResult);
    }
  }, [attemptId]);

  return (
    <AppLayout>
      {!result ? (
        <div className="h-40 bg-white rounded-2xl border border-slate-200 animate-pulse" />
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
              <div key={item.question_id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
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
                <p className="text-xs">
                  {t("உங்கள் பதில்:", "Selected:")} <strong>{item.selected_answer || "-"}</strong> ·{" "}
                  <span className="text-emerald-700">
                    {t("சரியான பதில்:", "Correct:")} <strong>{item.correct_answer}</strong>
                  </span>
                </p>
                <p className="text-sm text-slate-700 bg-[#FAF9F6] p-3 rounded-xl tamil-leading">
                  {item.explanation_ta}
                </p>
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
    </AppLayout>
  );
};
