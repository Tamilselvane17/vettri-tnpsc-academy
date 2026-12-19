import React, { useEffect, useState } from "react";
import { Bookmark, Check, Layers, RotateCcw, Trash2 } from "lucide-react";
import { apiRequest } from "../api/client";
import { FlipCard3D } from "../components/Interactive3D";
import { AppLayout } from "../components/Layout";
import { useLang } from "../context/LanguageContext";

interface BookmarkItem {
  id: number;
  question_id: number;
  question_text_ta: string;
  correct_answer: string;
  explanation_ta: string;
  is_difficult: boolean;
}

interface RevisionItem {
  id: number;
  question_id: number;
  question_text_ta: string;
  correct_answer: string;
  explanation_ta: string;
  options: Array<{ option_label: string; option_text_ta: string }>;
  source_reason: string;
  wrong_count: number;
  repetition_stage: number;
  next_review_date: string;
  is_mastered: boolean;
}

export const RevisionCentrePage: React.FC = () => {
  const { t } = useLang();
  const [tab, setTab] = useState<"spaced" | "bookmarks" | "flashcards">("spaced");
  const [dueOnly, setDueOnly] = useState(false);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [revisions, setRevisions] = useState<RevisionItem[]>([]);
  const [retryFeedback, setRetryFeedback] = useState<Record<number, { selected: string; is_correct: boolean; explanation_ta: string }>>({});
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [error, setError] = useState("");

  const loadData = async () => {
    setError("");
    try {
      const [bms, revs] = await Promise.all([
        apiRequest<BookmarkItem[]>("/revision/bookmarks"),
        apiRequest<RevisionItem[]>(`/revision/items${dueOnly ? "?due_only=true" : ""}`),
      ]);
      setBookmarks(bms);
      setRevisions(revs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load revision items");
    }
  };

  useEffect(() => {
    loadData();
  }, [dueOnly]);

  const handleReview = async (id: number, remembered: boolean) => {
    await apiRequest(`/revision/items/${id}/review`, {
      method: "POST",
      body: JSON.stringify({ remembered }),
    });
    await loadData();
  };

  const handleRetryOption = async (id: number, selectedAnswer: string) => {
    setError("");
    try {
      const res = await apiRequest<{ is_correct: boolean; explanation_ta: string }>(
        `/revision/items/${id}/retry`,
        {
          method: "POST",
          body: JSON.stringify({ selected_answer: selectedAnswer }),
        }
      );
      setRetryFeedback((prev) => ({ ...prev, [id]: { ...res, selected: selectedAnswer } }));
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Retry failed");
    }
  };

  const handleDeleteBookmark = async (questionId: number) => {
    await apiRequest(`/revision/bookmarks/${questionId}`, { method: "DELETE" });
    await loadData();
  };

  const activeCard = revisions[cardIndex];

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#0F2342] flex items-center gap-2.5">
              <RotateCcw className="w-6 h-6 text-teal-700" />
              {t("திருப்புதல் மையம்", "Revision Centre")}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {t(
                "தவறுகள் நோட்டு, சேமித்த வினாக்கள், Flashcards மற்றும் இடைவெளி திருப்புதல் (Spaced Repetition).",
                "Wrong-answer notebook, bookmarks, flashcards, and spaced repetition."
              )}
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1">
            <button
              onClick={() => setTab("spaced")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === "spaced" ? "bg-[#0F2342] text-white" : "text-slate-600"
              }`}
            >
              {t("தவறுகள் & திருப்புதல்", "Wrong Notebook & Due")} ({revisions.length})
            </button>
            <button
              onClick={() => setTab("bookmarks")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === "bookmarks" ? "bg-[#0F2342] text-white" : "text-slate-600"
              }`}
            >
              {t("சேமித்தவை", "Bookmarks")} ({bookmarks.length})
            </button>
            <button
              onClick={() => {
                setTab("flashcards");
                setCardIndex(0);
                setFlipped(false);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === "flashcards" ? "bg-[#0F2342] text-white" : "text-slate-600"
              }`}
            >
              <Layers className="w-3.5 h-3.5 inline mr-1" />
              {t("நினைவு அட்டைகள்", "Flashcards")}
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {error}
          </div>
        )}

        {tab === "spaced" && (
          <div className="space-y-3">
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setDueOnly(false)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  !dueOnly ? "bg-[#0F2342] text-white" : "bg-white border border-slate-200 text-slate-600"
                }`}
              >
                {t("அனைத்தும்", "All Items")}
              </button>
              <button
                onClick={() => setDueOnly(true)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  dueOnly ? "bg-teal-700 text-white" : "bg-white border border-slate-200 text-slate-600"
                }`}
              >
                {t("இன்று திருப்புதல் செய்ய வேண்டியவை", "Due Today")}
              </button>
            </div>
            {revisions.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                {t("தவறான வினாக்கள் எதுவும் நிலுவையில் இல்லை!", "No revision items yet.")}
              </div>
            ) : (
              revisions.map((item) => (
                <div key={item.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-semibold">
                      {t(`தவறு: ${item.wrong_count}x`, `Missed ${item.wrong_count}x`)}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {t(`அடுத்த திருப்புதல்: ${item.next_review_date}`, `Next review: ${item.next_review_date}`)}
                    </span>
                    {item.is_mastered && (
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">
                        Mastered
                      </span>
                    )}
                  </div>
                  <p className="font-bold text-[#0F2342] tamil-leading">{item.question_text_ta}</p>
                  {item.options && item.options.length > 0 && (
                    <div className="grid sm:grid-cols-2 gap-2">
                      {item.options.map((opt) => {
                        const fb = retryFeedback[item.id];
                        const isSelected = fb?.selected === opt.option_label;
                        return (
                          <button
                            key={opt.option_label}
                            onClick={() => handleRetryOption(item.id, opt.option_label)}
                            className={`p-2.5 rounded-xl border text-left text-xs cursor-pointer ${
                              isSelected
                                ? fb.is_correct
                                  ? "border-emerald-500 bg-emerald-50 text-emerald-900 font-semibold"
                                  : "border-rose-400 bg-rose-50 text-rose-900 font-semibold"
                                : "border-slate-200 hover:border-teal-600 text-slate-800"
                            }`}
                          >
                            <strong>{opt.option_label}.</strong> {opt.option_text_ta}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {retryFeedback[item.id] && (
                    <div
                      className={`p-3 rounded-xl text-xs font-medium ${
                        retryFeedback[item.id].is_correct
                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : "bg-rose-50 text-rose-800 border border-rose-200"
                      }`}
                    >
                      {retryFeedback[item.id].is_correct
                        ? t("சரி! மீண்டும் முயற்சியில் வெற்றி.", "Correct!")
                        : t(`தவறு! சரியான பதில்: ${item.correct_answer}`, `Incorrect! Correct: ${item.correct_answer}`)}{" "}
                      — {retryFeedback[item.id].explanation_ta}
                    </div>
                  )}
                  <p className="text-xs text-emerald-700 font-semibold">
                    {t("சரியான பதில்:", "Correct:")} {item.correct_answer}
                  </p>
                  <p className="text-sm text-slate-700 bg-[#FAF9F6] p-3 rounded-xl tamil-leading">
                    {item.explanation_ta}
                  </p>
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => handleReview(item.id, true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {t("நினைவில் உள்ளது", "Remembered")}
                    </button>
                    <button
                      onClick={() => handleReview(item.id, false)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      {t("மீண்டும் பயிற்சி செய்", "Review Again Tomorrow")}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "bookmarks" && (
          <div className="space-y-3">
            {bookmarks.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                {t("சேமிக்கப்பட்ட வினாக்கள் இல்லை.", "No bookmarked questions yet.")}
              </div>
            ) : (
              bookmarks.map((bm) => (
                <div key={bm.id} className="bg-white rounded-2xl border border-slate-200 p-5 flex justify-between gap-4">
                  <div className="space-y-2">
                    <p className="font-bold text-[#0F2342] flex items-center gap-2">
                      <Bookmark className="w-4 h-4 text-teal-700 shrink-0" />
                      {bm.question_text_ta}
                    </p>
                    <p className="text-xs text-emerald-700 font-semibold">
                      {t("பதில்:", "Answer:")} {bm.correct_answer}
                    </p>
                    <p className="text-sm text-slate-600 tamil-leading">{bm.explanation_ta}</p>
                  </div>
                  <button
                    onClick={() => handleDeleteBookmark(bm.question_id)}
                    className="text-rose-600 hover:text-rose-800 h-fit cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "flashcards" && (
          <div className="max-w-xl mx-auto">
            {!activeCard ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                {t("Flashcards-க்கு வினாக்கள் இல்லை.", "No items for flashcards yet.")}
              </div>
            ) : (
              <div className="space-y-5">
                <FlipCard3D
                  flipped={flipped}
                  onFlip={() => setFlipped(!flipped)}
                  className="min-h-[280px]"
                  front={
                    <div className="w-full h-full min-h-[280px] rounded-3xl bg-gradient-to-br from-white via-[#FAF9F6] to-teal-50/60 border-2 border-[#0F2342]/15 p-8 flex flex-col justify-center items-center text-center shadow-lg">
                      <span className="px-3 py-1 rounded-full bg-[#0F2342]/5 text-teal-800 text-xs font-bold mb-4">
                        {t("வினா (3D அட்டையைத் திருப்ப கிளிக் செய்)", "Question (Click to 3D Flip)")}
                      </span>
                      <p className="font-tamil-display text-lg sm:text-xl font-bold text-[#0F2342] tamil-leading">
                        {activeCard.question_text_ta}
                      </p>
                    </div>
                  }
                  back={
                    <div className="w-full h-full min-h-[280px] rounded-3xl bg-gradient-to-br from-[#0F2342] via-[#16325C] to-teal-900 text-white border-2 border-teal-400/40 p-8 flex flex-col justify-center items-center text-center shadow-xl">
                      <span className="px-3 py-1 rounded-full bg-teal-500/20 text-teal-200 text-xs font-bold mb-3">
                        {t("சரியான விடை & விளக்கம்", "Answer & Explanation")}
                      </span>
                      <p className="text-xl font-bold text-emerald-300 mb-3">
                        {activeCard.correct_answer}
                      </p>
                      <p className="text-sm text-slate-100 tamil-leading max-w-md">
                        {activeCard.explanation_ta}
                      </p>
                    </div>
                  }
                />
                <div className="flex justify-between items-center">
                  <button
                    disabled={cardIndex === 0}
                    onClick={() => {
                      setCardIndex((i) => i - 1);
                      setFlipped(false);
                    }}
                    className="card-3d px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    {t("← முந்தைய", "← Prev")}
                  </button>
                  <span className="text-sm text-slate-500 font-mono-num">
                    {cardIndex + 1} / {revisions.length}
                  </span>
                  <button
                    disabled={cardIndex === revisions.length - 1}
                    onClick={() => {
                      setCardIndex((i) => i + 1);
                      setFlipped(false);
                    }}
                    className="btn-3d px-4 py-2 rounded-xl bg-[#0F2342] text-white text-sm font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    {t("அடுத்த →", "Next →")}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </AppLayout>
  );
};
