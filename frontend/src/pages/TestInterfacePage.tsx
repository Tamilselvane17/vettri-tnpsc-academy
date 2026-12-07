import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { BookmarkCheck, Clock, Save } from "lucide-react";
import { apiRequest } from "../api/client";
import { useLang } from "../context/LanguageContext";

interface TestPayload {
  attempt_id: number;
  mock_test: {
    id: number;
    title_ta: string;
    duration_minutes: number;
    total_questions: number;
    max_marks: number;
  };
  remaining_seconds: number;
  saved_state: { answers?: Record<string, string>; marked_for_review?: number[] };
  questions: Array<{
    id: number;
    order: number;
    question_text_ta: string;
    options: Array<{ option_label: string; option_text_ta: string }>;
  }>;
}

export const TestInterfacePage: React.FC = () => {
  const { testId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useLang();

  const [data, setData] = useState<TestPayload | null>(
    (location.state as { startPayload?: TestPayload } | null)?.startPayload || null
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [marked, setMarked] = useState<number[]>([]);
  const [remaining, setRemaining] = useState<number>(0);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittedRef = useRef(false);

  useEffect(() => {
    if (!data && testId) {
      apiRequest<TestPayload>(`/mock-tests/${testId}/start`, { method: "POST" }).then((res) => {
        setData(res);
        setAnswers(res.saved_state?.answers || {});
        setMarked(res.saved_state?.marked_for_review || []);
        setRemaining(res.remaining_seconds);
      });
    } else if (data) {
      setAnswers(data.saved_state?.answers || {});
      setMarked(data.saved_state?.marked_for_review || []);
      setRemaining(data.remaining_seconds);
    }
  }, [testId]);

  useEffect(() => {
    if (!data || remaining <= 0) return;
    const timer = setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          if (!submittedRef.current) {
            handleSubmit(true);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [data]);

  const handleSaveAndContinue = async () => {
    if (!data) return;
    const elapsed = data.mock_test.duration_minutes * 60 - remaining;
    await apiRequest(`/mock-tests/attempts/${data.attempt_id}/save`, {
      method: "PATCH",
      body: JSON.stringify({ answers, marked_for_review: marked, elapsed_seconds: Math.max(0, elapsed) }),
    });
    navigate("/mock-tests");
  };

  const handleSubmit = async (auto = false) => {
    if (!data || submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    const elapsed = Math.max(1, data.mock_test.duration_minutes * 60 - remaining);
    await apiRequest(`/mock-tests/attempts/${data.attempt_id}/submit`, {
      method: "POST",
      body: JSON.stringify({
        answers,
        marked_for_review: marked,
        time_taken_seconds: elapsed,
        auto_submitted: auto,
      }),
    });
    navigate(`/results/${data.attempt_id}`, { replace: true });
  };

  if (!data || data.questions.length === 0) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center text-sm text-slate-600">
        {t("தேர்வு தயாராகிறது...", "Loading exam interface...")}
      </div>
    );
  }

  const currentQ = data.questions[currentIndex];
  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const isMarked = marked.includes(currentQ.id);

  const toggleMark = () => {
    setMarked((prev) =>
      prev.includes(currentQ.id) ? prev.filter((id) => id !== currentQ.id) : [...prev, currentQ.id]
    );
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] flex flex-col">
      {/* Top Exam Bar */}
      <header className="bg-[#0F2342] text-white px-4 sm:px-8 py-3.5 flex items-center justify-between">
        <div>
          <h1 className="font-bold text-sm sm:text-base">{data.mock_test.title_ta}</h1>
          <p className="text-xs text-teal-300">
            {t("வினா", "Question")} {currentIndex + 1} / {data.questions.length}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-3 py-1.5 rounded-xl bg-white/10 font-mono text-sm flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-teal-300" />
            {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
          </div>
          <button
            onClick={handleSaveAndContinue}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {t("சேமித்து வெளியேறு", "Save & Exit")}
          </button>
          <button
            onClick={() => setShowConfirm(true)}
            className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-xs sm:text-sm font-semibold cursor-pointer"
          >
            {t("சமர்ப்பி", "Submit")}
          </button>
        </div>
      </header>

      <div className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 grid lg:grid-cols-12 gap-6">
        {/* Question Card */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between shadow-xs">
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                Q.{currentIndex + 1}
              </span>
              <button
                onClick={toggleMark}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  isMarked ? "bg-amber-100 text-amber-800" : "border border-slate-200 text-slate-600"
                }`}
              >
                <BookmarkCheck className="w-3.5 h-3.5" />
                {isMarked ? t("மறுபரிசீலனை குறிக்கப்பட்டது", "Marked for Review") : t("மறுபரிசீலனைக்குக் குறி", "Mark for Review")}
              </button>
            </div>

            <p className="text-base sm:text-lg font-bold text-[#0F2342] tamil-leading">
              {currentQ.question_text_ta}
            </p>

            <div className="space-y-2.5">
              {currentQ.options.map((opt) => {
                const selected = answers[String(currentQ.id)] === opt.option_label;
                return (
                  <button
                    key={opt.option_label}
                    onClick={() => setAnswers({ ...answers, [String(currentQ.id)]: opt.option_label })}
                    className={`w-full p-3.5 rounded-xl border text-left text-sm transition-colors cursor-pointer ${
                      selected
                        ? "border-[#0F2342] bg-[#0F2342] text-white font-semibold"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <span className="font-bold mr-2">{opt.option_label}.</span>
                    {opt.option_text_ta}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between pt-6 mt-6 border-t border-slate-100">
            <button
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((i) => i - 1)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold disabled:opacity-40 cursor-pointer"
            >
              {t("← முந்தையது", "← Previous")}
            </button>
            <button
              disabled={currentIndex === data.questions.length - 1}
              onClick={() => setCurrentIndex((i) => i + 1)}
              className="px-4 py-2 rounded-xl bg-[#0F2342] text-white text-sm font-semibold disabled:opacity-40 cursor-pointer"
            >
              {t("அடுத்தது →", "Next →")}
            </button>
          </div>
        </div>

        {/* Question Palette */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 h-fit shadow-xs">
          <h2 className="font-bold text-[#0F2342] text-sm mb-3">
            {t("வினாப் பலகை", "Question Palette")}
          </h2>
          <div className="grid grid-cols-5 gap-2">
            {data.questions.map((q, idx) => {
              const answered = Boolean(answers[String(q.id)]);
              const rev = marked.includes(q.id);
              return (
                <button
                  key={q.id}
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-9 rounded-lg text-xs font-bold cursor-pointer border ${
                    idx === currentIndex ? "ring-2 ring-[#0F2342]" : ""
                  } ${
                    rev
                      ? "bg-amber-100 border-amber-300 text-amber-900"
                      : answered
                      ? "bg-teal-600 border-teal-700 text-white"
                      : "bg-slate-50 border-slate-200 text-slate-700"
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {showConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-xl">
            <h3 className="font-bold text-[#0F2342] text-lg">{t("தேர்வைச் சமர்ப்பிக்கவா?", "Submit Mock Test?")}</h3>
            <p className="text-sm text-slate-600">
              {t(
                `பதிலளித்த வினாக்கள்: ${Object.keys(answers).length} / ${data.questions.length}`,
                `Answered: ${Object.keys(answers).length} of ${data.questions.length} questions.`
              )}
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowConfirm(false)}
                className="flex-1 py-2 rounded-xl border border-slate-200 text-sm font-semibold cursor-pointer"
              >
                {t("தொடர்", "Cancel")}
              </button>
              <button
                disabled={submitting}
                onClick={() => handleSubmit(false)}
                className="flex-1 py-2 rounded-xl bg-teal-700 text-white text-sm font-semibold cursor-pointer"
              >
                {t("உறுதி செய்", "Confirm Submit")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
