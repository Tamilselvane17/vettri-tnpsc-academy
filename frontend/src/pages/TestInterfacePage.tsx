import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { AlertCircle, BookmarkCheck, Clock, ExternalLink, RotateCcw, Save, Star, Volume2, VolumeX } from "lucide-react";
import { apiRequest } from "../api/client";
import { useLang } from "../context/LanguageContext";
import { playCorrectSound, playWrongSound } from "../utils/soundEffects";

interface TestPayload {
  attempt_id: number;
  expired_auto_submitted?: boolean;
  mock_test: {
    id: number;
    title_ta: string;
    duration_minutes: number;
    total_questions: number;
    max_marks: number;
    sound_feedback_enabled?: boolean;
    is_important?: boolean;
    pdf_url?: string | null;
    badge_ta?: string | null;
    badge_en?: string | null;
  };
  remaining_seconds: number;
  saved_state: { answers?: Record<string, string>; marked_for_review?: number[] };
  questions: Array<{
    id: number;
    order: number;
    question_text_ta: string;
    difficulty?: string;
    correct_answer?: string;
    options: Array<{ option_label: string; option_text_ta: string }>;
  }>;
}

export const TestInterfacePage: React.FC = () => {
  const { testId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useLang();

  const initialPayload = (location.state as { startPayload?: TestPayload } | null)?.startPayload || null;

  const [data, setData] = useState<TestPayload | null>(initialPayload);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>(initialPayload?.saved_state?.answers || {});
  const [marked, setMarked] = useState<number[]>(initialPayload?.saved_state?.marked_for_review || []);
  const [remaining, setRemaining] = useState<number>(initialPayload?.remaining_seconds ?? 0);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [soundMuted, setSoundMuted] = useState(false);
  const [answerFeedback, setAnswerFeedback] = useState<Record<number, "correct" | "wrong">>({});
  const [error, setError] = useState("");
  const submittedRef = useRef(false);

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const markedRef = useRef(marked);
  markedRef.current = marked;
  const remainingRef = useRef(remaining);
  remainingRef.current = remaining;

  useEffect(() => {
    if (!initialPayload && testId) {
      apiRequest<TestPayload>(`/mock-tests/${testId}/start`, { method: "POST" })
        .then((res) => {
          if (res.expired_auto_submitted) {
            navigate(`/results/${res.attempt_id}`, { replace: true });
            return;
          }
          setData(res);
          setAnswers(res.saved_state?.answers || {});
          setMarked(res.saved_state?.marked_for_review || []);
          setRemaining(res.remaining_seconds);
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : t("தேர்வைத் தொடங்க முடியவில்லை.", "Could not load test."));
        });
    }
  }, [testId]);

  const handleSubmit = async (auto = false) => {
    if (!data || submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    setError("");
    try {
      const elapsed = Math.max(1, data.mock_test.duration_minutes * 60 - remainingRef.current);
      await apiRequest(`/mock-tests/attempts/${data.attempt_id}/submit`, {
        method: "POST",
        body: JSON.stringify({
          answers: answersRef.current,
          marked_for_review: markedRef.current,
          time_taken_seconds: elapsed,
          auto_submitted: auto,
        }),
      });
      navigate(`/results/${data.attempt_id}`, { replace: true });
    } catch (err) {
      submittedRef.current = false;
      setSubmitting(false);
      setError(err instanceof Error ? err.message : t("சமர்ப்பிப்பு தோல்வியடைந்தது.", "Submission failed."));
    }
  };

  // Live countdown timer & periodic auto-save every 30s
  useEffect(() => {
    if (!data?.attempt_id) return;
    if (remainingRef.current <= 0) {
      if (!submittedRef.current) {
        handleSubmit(true);
      }
      return;
    }

    const countdown = setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(countdown);
          if (!submittedRef.current) {
            handleSubmit(true);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    const autoSaver = setInterval(() => {
      if (submittedRef.current) return;
      const elapsed = Math.max(0, data.mock_test.duration_minutes * 60 - remainingRef.current);
      apiRequest(`/mock-tests/attempts/${data.attempt_id}/save`, {
        method: "PATCH",
        body: JSON.stringify({
          answers: answersRef.current,
          marked_for_review: markedRef.current,
          elapsed_seconds: elapsed,
        }),
      }).catch(() => {});
    }, 30000);

    return () => {
      clearInterval(countdown);
      clearInterval(autoSaver);
    };
  }, [data?.attempt_id]);

  const handleSaveAndContinue = async () => {
    if (!data) return;
    setError("");
    try {
      const elapsed = Math.max(0, data.mock_test.duration_minutes * 60 - remaining);
      await apiRequest(`/mock-tests/attempts/${data.attempt_id}/save`, {
        method: "PATCH",
        body: JSON.stringify({ answers, marked_for_review: marked, elapsed_seconds: elapsed }),
      });
      navigate("/mock-tests");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("சேமிக்க முடியவில்லை.", "Failed to save progress."));
    }
  };

  if (error && !data) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-rose-200 p-6 max-w-md w-full text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
          <p className="text-sm text-rose-700">{error}</p>
          <button
            onClick={() => navigate("/mock-tests")}
            className="px-4 py-2 rounded-xl bg-[#0F2342] text-white text-sm font-semibold cursor-pointer"
          >
            {t("மாதிரித் தேர்வுகளுக்குத் திரும்பு", "Back to Mock Tests")}
          </button>
        </div>
      </div>
    );
  }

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
  const answeredCount = data.questions.filter((q) => Boolean(answers[String(q.id)])).length;
  const isSoundFeedbackTest =
    data.mock_test.max_marks < 16 && Boolean(data.mock_test.sound_feedback_enabled ?? true);
  const isImportantTest = Boolean(data.mock_test.is_important);

  const handleSelectOption = (optionLabel: string) => {
    setAnswers((prev) => ({ ...prev, [String(currentQ.id)]: optionLabel }));
    if (isSoundFeedbackTest && currentQ.correct_answer) {
      const isRight = optionLabel.trim().toUpperCase() === currentQ.correct_answer.trim().toUpperCase();
      setAnswerFeedback((prev) => ({ ...prev, [currentQ.id]: isRight ? "correct" : "wrong" }));
      if (!soundMuted) {
        if (isRight) playCorrectSound();
        else playWrongSound();
      }
    }
  };

  const toggleMark = () => {
    setMarked((prev) =>
      prev.includes(currentQ.id) ? prev.filter((id) => id !== currentQ.id) : [...prev, currentQ.id]
    );
  };

  const clearCurrentAnswer = () => {
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[String(currentQ.id)];
      return next;
    });
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] flex flex-col">
      {/* Top Exam Bar */}
      <header
        className={`text-white px-4 sm:px-8 py-3.5 flex items-center justify-between ${
          isImportantTest
            ? "bg-gradient-to-r from-[#4C1D95] via-[#6D28D9] to-[#9D174D] border-b-4 border-amber-300"
            : "bg-[#0F2342]"
        }`}
      >
        <div>
          <div className="flex flex-wrap items-center gap-2">
            {isImportantTest && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-300 text-[#3B0764] text-[11px] font-extrabold">
                <Star className="w-3 h-3 fill-[#3B0764]" />
                {t(data.mock_test.badge_ta || "முக்கிய வினாக்கள்", data.mock_test.badge_en || "Important")}
              </span>
            )}
            <h1 className="font-bold text-sm sm:text-base">{data.mock_test.title_ta}</h1>
            {isImportantTest && data.mock_test.pdf_url && (
              <a
                href={data.mock_test.pdf_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/15 hover:bg-white/25 text-amber-200 text-[11px] font-semibold"
              >
                <ExternalLink className="w-3 h-3" />
                PDF
              </a>
            )}
          </div>
          <p className="text-xs text-teal-300">
            {t("வினா", "Question")} {currentIndex + 1} / {data.questions.length} ·{" "}
            {answeredCount} {t("பதிலளிக்கப்பட்டது", "answered")}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {isSoundFeedbackTest && (
            <button
              type="button"
              onClick={() => setSoundMuted((m) => !m)}
              title={soundMuted ? t("ஒலியை இயக்கு", "Unmute Answer Sounds") : t("ஒலியை நிறுத்து", "Mute Answer Sounds")}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
            >
              {soundMuted ? (
                <VolumeX className="w-4 h-4 text-slate-300" />
              ) : (
                <Volume2 className="w-4 h-4 text-teal-300" />
              )}
              <span className="hidden md:inline">
                {soundMuted ? t("ஒலி இல்லை", "Muted") : t("ஒலி (<16 மதிப்.)", "Sound On")}
              </span>
            </button>
          )}
          <div
            className={`px-3 py-1.5 rounded-xl font-mono text-sm flex items-center gap-1.5 ${
              remaining <= 60 ? "bg-rose-600 text-white animate-pulse" : "bg-white/10"
            }`}
          >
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

      {error && (
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-4">
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        </div>
      )}

      <div className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 grid lg:grid-cols-12 gap-6">
        {/* Question Card */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between shadow-xs">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                  Q.{currentIndex + 1}
                </span>
                {currentQ.difficulty && (
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full capitalize ${
                      currentQ.difficulty === "hard"
                        ? "bg-rose-50 text-rose-700 border border-rose-200"
                        : currentQ.difficulty === "easy"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-amber-50 text-amber-800 border border-amber-200"
                    }`}
                  >
                    {currentQ.difficulty}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {answers[String(currentQ.id)] && (
                  <button
                    type="button"
                    onClick={clearCurrentAnswer}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {t("பதில் அழி", "Clear")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={toggleMark}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    isMarked ? "bg-amber-100 text-amber-800" : "border border-slate-200 text-slate-600"
                  }`}
                >
                  <BookmarkCheck className="w-3.5 h-3.5" />
                  {isMarked ? t("மறுபரிசீலனை குறிக்கப்பட்டது", "Marked for Review") : t("மறுபரிசீலனைக்குக் குறி", "Mark for Review")}
                </button>
              </div>
            </div>

            <p className="text-base sm:text-lg font-bold text-[#0F2342] tamil-leading">
              {currentQ.question_text_ta}
            </p>

            <div className="space-y-2.5">
              {currentQ.options.map((opt) => {
                const selected = answers[String(currentQ.id)] === opt.option_label;
                const fb = isSoundFeedbackTest ? answerFeedback[currentQ.id] : undefined;
                const isThisCorrect =
                  fb &&
                  selected &&
                  currentQ.correct_answer &&
                  opt.option_label.trim().toUpperCase() === currentQ.correct_answer.trim().toUpperCase();
                let btnCls = "border-slate-200 hover:bg-slate-50";
                if (selected) {
                  if (fb && isThisCorrect) {
                    btnCls = "border-emerald-600 bg-emerald-600 text-white font-semibold";
                  } else if (fb && !isThisCorrect) {
                    btnCls = "border-rose-600 bg-rose-600 text-white font-semibold";
                  } else {
                    btnCls = "border-[#0F2342] bg-[#0F2342] text-white font-semibold";
                  }
                }
                return (
                  <button
                    key={opt.option_label}
                    onClick={() => handleSelectOption(opt.option_label)}
                    className={`w-full p-3.5 rounded-xl border text-left text-sm transition-colors cursor-pointer ${btnCls}`}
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
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 h-fit shadow-xs space-y-4">
          <h2 className="font-bold text-[#0F2342] text-sm">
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
          <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-[11px] text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-teal-600 inline-block" />
              {t("பதில்", "Answered")} ({answeredCount})
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-amber-200 border border-amber-300 inline-block" />
              {t("குறிப்பு", "Review")} ({marked.length})
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-slate-100 border border-slate-300 inline-block" />
              {t("மீதி", "Left")} ({data.questions.length - answeredCount})
            </span>
          </div>
        </div>
      </div>

      {showConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-xl">
            <h3 className="font-bold text-[#0F2342] text-lg">{t("தேர்வைச் சமர்ப்பிக்கவா?", "Submit Mock Test?")}</h3>
            <p className="text-sm text-slate-600">
              {t(
                `பதிலளித்த வினாக்கள்: ${answeredCount} / ${data.questions.length}`,
                `Answered: ${answeredCount} of ${data.questions.length} questions.`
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
                className="flex-1 py-2 rounded-xl bg-teal-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {submitting ? t("சமர்ப்பிக்கிறது...", "Submitting...") : t("உறுதி செய்", "Confirm Submit")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
