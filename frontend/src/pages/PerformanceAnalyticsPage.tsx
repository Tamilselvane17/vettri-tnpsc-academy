import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, LineChart as LineIcon, RotateCcw, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiRequest } from "../api/client";
import { AnimatedCounter, Tilt3DCard } from "../components/Interactive3D";
import { AppLayout } from "../components/Layout";
import { useLang } from "../context/LanguageContext";

interface AnalyticsData {
  overall_accuracy_pct: number;
  total_questions_answered: number;
  avg_time_per_question_sec: number;
  learning_consistency_days_14: number;
  category_performance: Array<{ label_ta: string; accuracy_pct: number; total: number }>;
  strong_chapters: Array<{ chapter_title_ta: string; accuracy_pct: number }>;
  weak_chapters: Array<{ chapter_title_ta: string; accuracy_pct: number }>;
  repeatedly_wrong_questions: Array<{ question_id: number; question_text_ta: string; wrong_count: number }>;
  mock_test_trends: Array<{ title_ta: string; accuracy_pct: number; score: number }>;
  recommendations_ta: string[];
}

export const PerformanceAnalyticsPage: React.FC = () => {
  const { t } = useLang();
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest<AnalyticsData>("/analytics/performance")
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load analytics"));
  }, []);

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2342] flex items-center gap-2.5">
            <LineIcon className="w-6 h-6 text-teal-700" />
            {t("AI திறன் பகுப்பாய்வு", "AI Performance Analysis")}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {t(
              "உங்கள் உண்மையான பயிற்சி & தேர்வுத் தரவுகளின் அடிப்படையில் தனிப்பயனாக்கப்பட்ட தமிழ் பரிந்துரைகள்.",
              "Personalized Tamil recommendations grounded in your actual practice and mock test metrics."
            )}
          </p>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!data ? (
          !error ? <div className="h-40 bg-white rounded-2xl border border-slate-200 animate-pulse" /> : null
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Tilt3DCard className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <p className="text-xs text-slate-500">{t("ஒட்டுமொத்த துல்லியம்", "Overall Accuracy")}</p>
                <p className="text-2xl font-bold text-teal-700 mt-1">
                  <AnimatedCounter value={data.overall_accuracy_pct} decimals={1} suffix="%" />
                </p>
              </Tilt3DCard>
              <Tilt3DCard className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <p className="text-xs text-slate-500">{t("பதிலளித்த வினாக்கள்", "Questions Attempted")}</p>
                <p className="text-2xl font-bold text-[#0F2342] mt-1">
                  <AnimatedCounter value={data.total_questions_answered} />
                </p>
              </Tilt3DCard>
              <Tilt3DCard className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <p className="text-xs text-slate-500">{t("ஒரு வினாவிற்கு நேரம்", "Avg Time / Question")}</p>
                <p className="text-2xl font-bold text-[#0F2342] mt-1">
                  <AnimatedCounter value={data.avg_time_per_question_sec} decimals={1} suffix="s" />
                </p>
              </Tilt3DCard>
              <Tilt3DCard className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <p className="text-xs text-slate-500">{t("தொடர் நாட்கள் (14d)", "Consistency (14d)")}</p>
                <p className="text-2xl font-bold text-[#0F2342] mt-1 font-mono-num">
                  <AnimatedCounter value={data.learning_consistency_days_14} /> / 14
                </p>
              </Tilt3DCard>
            </div>

            {/* AI Recommendations */}
            <div className="bg-teal-50 border border-teal-200 rounded-2xl p-6 space-y-3">
              <h2 className="font-bold text-[#0F2342] flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-teal-700" />
                {t("தனிப்பயன் AI தமிழ் பரிந்துரைகள்", "Personalized Tamil Study Recommendations")}
              </h2>
              <ul className="space-y-2 text-sm text-teal-950 tamil-leading">
                {data.recommendations_ta.map((rec, i) => (
                  <li key={i} className="bg-white/80 rounded-xl p-3 border border-teal-200/70">
                    {rec}
                  </li>
                ))}
              </ul>
            </div>

            {/* Charts */}
            <div className="grid lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5">
                <h3 className="font-bold text-[#0F2342] text-sm mb-4">
                  {t("பிரிவு வாரியான துல்லியம் (%)", "Category Accuracy (%)")}
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.category_performance}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="label_ta" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} />
                      <Tooltip />
                      <Bar dataKey="accuracy_pct" fill="#0D9488" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5">
                <h3 className="font-bold text-[#0F2342] text-sm mb-4">
                  {t("மாதிரித் தேர்வு மதிப்பெண் போக்கு", "Mock Test Accuracy Trend")}
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.mock_test_trends}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="title_ta" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} />
                      <Tooltip />
                      <Line type="monotone" dataKey="accuracy_pct" stroke="#0F2342" strokeWidth={2.5} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Strong vs Weak */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5">
                <h3 className="font-bold text-emerald-800 text-sm flex items-center gap-2 mb-3">
                  <TrendingUp className="w-4 h-4" />
                  {t("வலுவான இயல்கள்", "Strong Chapters")}
                </h3>
                {data.strong_chapters.length === 0 ? (
                  <p className="text-xs text-slate-500">{t("இன்னும் தரவு இல்லை.", "No data yet.")}</p>
                ) : (
                  <ul className="space-y-1.5 text-sm">
                    {data.strong_chapters.map((c) => (
                      <li key={c.chapter_title_ta} className="flex justify-between">
                        <span>{c.chapter_title_ta}</span>
                        <span className="font-semibold text-emerald-700">{c.accuracy_pct}%</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5">
                <h3 className="font-bold text-rose-800 text-sm flex items-center gap-2 mb-3">
                  <TrendingDown className="w-4 h-4" />
                  {t("கவனம் தேவைப்படும் இயல்கள்", "Weak Chapters Needing Revision")}
                </h3>
                {data.weak_chapters.length === 0 ? (
                  <p className="text-xs text-slate-500">{t("இன்னும் தரவு இல்லை.", "No data yet.")}</p>
                ) : (
                  <ul className="space-y-1.5 text-sm">
                    {data.weak_chapters.map((c) => (
                      <li key={c.chapter_title_ta} className="flex justify-between">
                        <span>{c.chapter_title_ta}</span>
                        <span className="font-semibold text-rose-600">{c.accuracy_pct}%</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            {/* Repeatedly Wrong Questions */}
            {data.repeatedly_wrong_questions.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-[#0F2342] text-sm flex items-center gap-2">
                    <RotateCcw className="w-4 h-4 text-rose-600" />
                    {t("மீண்டும் மீண்டும் தவறான வினாக்கள்", "Repeatedly Missed Questions")}
                  </h3>
                  <Link to="/revision" className="text-xs font-semibold text-teal-700 hover:underline">
                    {t("திருப்புதல் மையத்தில் பயிற்சி செய் →", "Practice in Revision Centre →")}
                  </Link>
                </div>
                <div className="divide-y divide-slate-100">
                  {data.repeatedly_wrong_questions.map((item) => (
                    <div key={item.question_id} className="py-2.5 flex items-start justify-between gap-3 text-sm">
                      <p className="text-slate-800 tamil-leading">{item.question_text_ta}</p>
                      <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 text-xs font-semibold shrink-0">
                        {item.wrong_count}x
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </AppLayout>
  );
};
