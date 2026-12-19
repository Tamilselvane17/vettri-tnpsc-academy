import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  Flame,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiRequest } from "../api/client";
import { AnimatedCounter, Tilt3DCard } from "../components/Interactive3D";
import { AppLayout } from "../components/Layout";
import { useAuth } from "../context/AuthContext";
import { useLang } from "../context/LanguageContext";

interface DashboardSummary {
  target_exam: string;
  daily_study_goal_minutes: number;
  daily_question_goal: number;
  today_questions_attempted: number;
  today_study_minutes: number;
  accuracy_pct: number;
  total_study_minutes: number;
  current_streak: number;
  total_points: number;
  completed_chapters: number;
  pending_chapters: number;
  total_chapters: number;
  weekly_chart: Array<{
    date: string;
    label: string;
    questions: number;
    correct: number;
    minutes: number;
  }>;
  calendar_30d?: Array<{
    date: string;
    day_num: number;
    questions_attempted: number;
    study_minutes: number;
    goal_met: boolean;
  }>;
  recent_mock_tests: Array<{
    id: number;
    mock_test_id: number;
    mock_test_title_ta?: string;
    score: number;
    max_score: number;
    accuracy_pct: number;
    status: string;
  }>;
}

export const StudentDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { t } = useLang();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest<DashboardSummary>("/dashboard/summary")
      .then(setSummary)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load dashboard"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Welcome Banner */}
        <div className="relative overflow-hidden bg-gradient-to-r from-[#0F2342] via-[#16325C] to-teal-900 animate-gradient-flow text-white rounded-2xl p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-lg shadow-[#0F2342]/15">
          <div>
            <p className="text-teal-300 text-xs sm:text-sm font-medium">
              {t("வணக்கம்", "Welcome back")} · {summary?.target_exam || user?.student_profile?.target_exam}
            </p>
            <h1 className="font-tamil-display text-xl sm:text-2xl font-bold mt-1">
              {t(`நல்வரவு, ${user?.full_name}!`, `Welcome, ${user?.full_name}!`)}
            </h1>
            <p className="font-tamil-quote text-teal-100 text-sm sm:text-base mt-1 tamil-leading">
              {t(
                "“முயற்சி திருவினை ஆக்கும்” — இன்றைய இலக்கை நிறைவேற்றுங்கள்.",
                "Stay consistent with your daily Tamil preparation target."
              )}
            </p>
          </div>
          <Link
            to="/practice"
            className="btn-3d inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-semibold text-sm transition-colors shrink-0"
          >
            <BookOpen className="w-4 h-4" />
            {t("தினசரி பயிற்சியைத் தொடங்கு", "Start Daily Practice")}
          </Link>
        </div>

        {/* Important 2027 PDFs & Mock Tests Highlight */}
        <div className="rounded-2xl bg-gradient-to-r from-[#4C1D95] via-[#6D28D9] to-[#9D174D] border-2 border-amber-300 p-5 text-white shadow-lg flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-300 text-[#3B0764] text-[11px] font-extrabold">
              <Sparkles className="w-3 h-3" />
              {t("புதிய 2027 முக்கியத் தொகுப்பு", "NEW 2027 IMPORTANT COLLECTION")}
            </span>
            <h2 className="font-tamil-display text-lg font-bold text-white">
              {t(
                "10-ஆம் வகுப்பு தமிழ் — 3 முக்கிய PDF வினாத்தாள்கள் & 300 கடின வினாத் தேர்வுகள்",
                "10th Tamil — 3 Important Question Paper PDFs & 300 Hard Mock Tests"
              )}
            </h2>
            <p className="text-xs text-amber-100">
              {t(
                "இயல்கள் 1–3 (100 வினாக்கள்), இயல்கள் 4–6 (100 வினாக்கள்) மற்றும் முழுப் பாடப்பகுதி (100 வினாக்கள்) — நேரடி ஆன்லைன் தேர்வு & PDF பதிவிறக்கம்.",
                "Units 1–3 (100 Qs), Units 4–6 (100 Qs) & Full 10th Syllabus (100 Qs) — available as highlighted online Mock Tests and downloadable PDFs."
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Link
              to="/mock-tests"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-300 hover:bg-amber-200 text-[#3B0764] text-xs font-extrabold shadow-sm transition-colors"
            >
              <ClipboardCheck className="w-4 h-4" />
              {t("முக்கியத் தேர்வுகளை எழுது", "Open Important Mock Tests")}
            </Link>
            <Link
              to="/important-pdfs"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-amber-200/50 text-white text-xs font-bold transition-colors"
            >
              <FileText className="w-4 h-4" />
              {t("முக்கிய PDF-களைப் பார்", "View Important PDFs")}
            </Link>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-28 bg-white rounded-2xl border border-slate-200 animate-pulse" />
            ))}
          </div>
        ) : summary ? (
          <>
            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Tilt3DCard className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                  <span>{t("இன்றைய இலக்கு", "Today's Target")}</span>
                  <Target className="w-4 h-4 text-teal-600" />
                </div>
                <p className="text-2xl font-bold text-[#0F2342] mt-2 font-mono-num">
                  <AnimatedCounter value={summary.today_questions_attempted} /> / {summary.daily_question_goal}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {summary.today_study_minutes} / {summary.daily_study_goal_minutes} {t("நிமிடங்கள்", "mins")}
                </p>
              </Tilt3DCard>

              <Tilt3DCard className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                  <span>{t("துல்லிய சதவீதம்", "Accuracy")}</span>
                  <TrendingUp className="w-4 h-4 text-teal-600" />
                </div>
                <p className="text-2xl font-bold text-teal-700 mt-2">
                  <AnimatedCounter value={summary.accuracy_pct} decimals={1} suffix="%" />
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {t("மொத்த புள்ளிகள்:", "Total Points:")} <strong className="font-mono-num">{summary.total_points}</strong>
                </p>
              </Tilt3DCard>

              <Tilt3DCard className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                  <span>{t("தொடர் கற்றல் (Streak)", "Learning Streak")}</span>
                  <Flame className="w-4 h-4 text-amber-500 animate-bounce" />
                </div>
                <p className="text-2xl font-bold text-[#0F2342] mt-2">
                  <AnimatedCounter value={summary.current_streak} /> {t("நாட்கள்", "days")}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  <Clock className="w-3 h-3 inline mr-1" />
                  {summary.total_study_minutes} {t("நிமிடம் மொத்தம்", "mins total")}
                </p>
              </Tilt3DCard>

              <Tilt3DCard className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
                <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                  <span>{t("இயல்கள் நிலை", "Chapters Status")}</span>
                  <CheckCircle2 className="w-4 h-4 text-teal-600" />
                </div>
                <p className="text-2xl font-bold text-[#0F2342] mt-2 font-mono-num">
                  <AnimatedCounter value={summary.completed_chapters} /> / {summary.total_chapters}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {summary.pending_chapters} {t("நிலுவையில் உள்ளன", "pending")}
                </p>
              </Tilt3DCard>
            </div>

            {/* Chart & Recommendations */}
            <div className="grid lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-bold text-[#0F2342] text-base flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-teal-700" />
                    {t("வாராந்திர பயிற்சி செயல்திறன்", "Weekly Practice Activity")}
                  </h2>
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={summary.weekly_chart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="questions" name={t("வினாக்கள்", "Questions")} fill="#0F2342" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="correct" name={t("சரி", "Correct")} fill="#0D9488" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between">
                <div>
                  <h2 className="font-bold text-[#0F2342] text-base flex items-center gap-2 mb-3">
                    <Award className="w-4 h-4 text-teal-700" />
                    {t("அடுத்த பரிந்துரைக்கப்பட்ட செயல்", "Recommended Next Activity")}
                  </h2>
                  <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 text-sm text-teal-900 tamil-leading">
                    {summary.total_chapters === 0
                      ? t(
                          "நிர்வாகி 6–10 ஆம் வகுப்பு தமிழ் பாடநூல்களைப் பதிவேற்றியதும், டிஜிட்டல் நூலகத்தில் இயல் வாரியாகப் படிக்கத் தொடங்கலாம்.",
                          "Once textbooks are uploaded by Admin, explore chapters in the Digital Library to begin."
                        )
                      : t(
                          `டிஜிட்டல் நூலகத்தில் ${summary.pending_chapters} இயல்கள் படிக்கத் தயாராக உள்ளன. 6-ஆம் வகுப்பு தமிழ் பாடநூலில் இருந்து தொடங்கவும்.`,
                          `You have ${summary.pending_chapters} chapters ready in the Digital Library. Start reading from 6th Std Tamil.`
                        )}
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100">
                  <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">
                    {t("சமீபத்திய மாதிரித் தேர்வுகள்", "Recent Mock Tests")}
                  </h3>
                  {summary.recent_mock_tests.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      {t("இதுவரை மாதிரித் தேர்வுகள் எழுதப்படவில்லை.", "No mock tests attempted yet.")}
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {summary.recent_mock_tests.map((attempt) => (
                        <li
                          key={attempt.id}
                          className="flex items-center justify-between text-sm py-1.5 border-b border-slate-100 last:border-0 gap-2"
                        >
                          <Link
                            to={attempt.status === "in_progress" ? `/test/${attempt.mock_test_id}` : `/results/${attempt.id}`}
                            className="truncate text-[#0F2342] hover:text-teal-700 hover:underline font-medium"
                          >
                            {attempt.mock_test_title_ta || `Mock #${attempt.mock_test_id}`}
                          </Link>
                          <span className="font-semibold text-teal-700 shrink-0">
                            {attempt.status === "in_progress"
                              ? t("தொடர்", "In Progress")
                              : `${attempt.score} / ${attempt.max_score} (${attempt.accuracy_pct}%)`}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>

            {/* Daily Progress Calendar (Last 30 Days) */}
            {summary.calendar_30d && summary.calendar_30d.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-bold text-[#0F2342] text-base flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-teal-700" />
                    {t("30-நாள் தினசரி முன்னேற்ற நாட்காட்டி", "30-Day Daily Progress Calendar")}
                  </h2>
                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-3 h-3 rounded bg-slate-100 border border-slate-200 inline-block" />
                      {t("பயிற்சி இல்லை", "Inactive")}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-3 h-3 rounded bg-teal-200 inline-block" />
                      {t("பயிற்சி", "Active")}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-3 h-3 rounded bg-teal-600 inline-block" />
                      {t("இலக்கு நிறைவு", "Goal Met")}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-10 sm:grid-cols-15 gap-2">
                  {summary.calendar_30d.map((day) => (
                    <div
                      key={day.date}
                      title={`${day.date}: ${day.questions_attempted} Qs, ${day.study_minutes} mins`}
                      className={`h-9 rounded-lg flex items-center justify-center text-xs font-semibold border ${
                        day.goal_met
                          ? "bg-teal-600 text-white border-teal-700"
                          : day.questions_attempted > 0 || day.study_minutes > 0
                          ? "bg-teal-100 text-teal-900 border-teal-300"
                          : "bg-slate-50 text-slate-400 border-slate-200"
                      }`}
                    >
                      {day.day_num}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : null}
      </div>
    </AppLayout>
  );
};
