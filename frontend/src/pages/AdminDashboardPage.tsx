import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  BookOpen,
  BrainCircuit,
  ClipboardList,
  ShieldCheck,
  Users,
} from "lucide-react";
import { apiRequest } from "../api/client";
import { ImportantHighlightBanner } from "../components/ImportantHighlightBanner";
import { AppLayout } from "../components/Layout";
import { useLang } from "../context/LanguageContext";

interface AdminOverview {
  total_students: number;
  total_textbooks: number;
  total_papers: number;
  total_chapters: number;
  total_questions: number;
  published_questions: number;
  pending_review_questions: number;
  total_mock_tests: number;
  open_reports: number;
}

interface StudentStat {
  id: number;
  full_name: string;
  email: string;
  is_active: boolean;
  target_exam: string;
  current_streak: number;
  total_points: number;
  total_study_minutes: number;
  practice_sessions: number;
  mock_attempts: number;
}

export const AdminDashboardPage: React.FC = () => {
  const { t } = useLang();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [students, setStudents] = useState<StudentStat[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    try {
      const [ov, stu] = await Promise.all([
        apiRequest<AdminOverview>("/admin/overview"),
        apiRequest<StudentStat[]>("/admin/students"),
      ]);
      setOverview(ov);
      setStudents(stu);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const toggleStudent = async (id: number) => {
    await apiRequest(`/admin/students/${id}/toggle-active`, { method: "PATCH" });
    await loadData();
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#0F2342] flex items-center gap-2.5">
              <ShieldCheck className="w-6 h-6 text-teal-700" />
              {t("நிர்வாகி முகப்புப் பலகை", "Admin Control Dashboard")}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {t("நூலக ஆவணங்கள், வினா வங்கி, தேர்வுகள் மற்றும் மாணவர் செயல்பாடுகள்", "Overview of textbooks, question bank, mock tests, and students")}
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              to="/admin/documents"
              className="px-4 py-2 rounded-xl bg-[#0F2342] text-white text-sm font-semibold hover:bg-[#16325C]"
            >
              {t("ஆவணங்கள் பதிவேற்று", "Upload Docs")}
            </Link>
            <Link
              to="/admin/questions"
              className="px-4 py-2 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800"
            >
              {t("AI வினா மேலாண்மை", "AI Questions")}
            </Link>
          </div>
        </div>

        <ImportantHighlightBanner />

        {loading || !overview ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 bg-white rounded-2xl border border-slate-200 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>{t("மொத்த மாணவர்கள்", "Total Students")}</span>
                <Users className="w-4 h-4 text-teal-700" />
              </div>
              <p className="text-2xl font-bold text-[#0F2342] mt-2">{overview.total_students}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>{t("பாடநூல்கள் / வினாத்தாள்கள்", "Books / PYQ Papers")}</span>
                <BookOpen className="w-4 h-4 text-teal-700" />
              </div>
              <p className="text-2xl font-bold text-[#0F2342] mt-2">
                {overview.total_textbooks} / {overview.total_papers}
              </p>
              <p className="text-xs text-slate-500 mt-1">{overview.total_chapters} {t("இயல்கள்", "chapters")}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>{t("வினா வங்கி", "Question Bank")}</span>
                <BrainCircuit className="w-4 h-4 text-teal-700" />
              </div>
              <p className="text-2xl font-bold text-teal-700 mt-2">
                {overview.published_questions} / {overview.total_questions}
              </p>
              <p className="text-xs text-amber-700 mt-1">
                {overview.pending_review_questions} {t("மதிப்பாய்வில்", "pending review")}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>{t("மாதிரித் தேர்வுகள் / புகார்கள்", "Mock Tests / Reports")}</span>
                {overview.open_reports > 0 ? (
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                ) : (
                  <ClipboardList className="w-4 h-4 text-teal-700" />
                )}
              </div>
              <p className="text-2xl font-bold text-[#0F2342] mt-2">
                {overview.total_mock_tests} / {overview.open_reports}
              </p>
            </div>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-bold text-[#0F2342]">{t("மாணவர்கள் & செயல்பாடு", "Student Statistics")}</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="px-4 py-3">{t("பெயர்", "Name")}</th>
                  <th className="px-4 py-3">{t("இலக்கு", "Target")}</th>
                  <th className="px-4 py-3">{t("தொடர்ச்சி", "Streak")}</th>
                  <th className="px-4 py-3">{t("புள்ளிகள்", "Points")}</th>
                  <th className="px-4 py-3">{t("பயிற்சிகள்", "Practice")}</th>
                  <th className="px-4 py-3">{t("நிலை", "Status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {students.map((stu) => (
                  <tr key={stu.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#0F2342]">{stu.full_name}</p>
                      <p className="text-xs text-slate-500">{stu.email}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{stu.target_exam}</td>
                    <td className="px-4 py-3">{stu.current_streak}d</td>
                    <td className="px-4 py-3 font-semibold text-teal-700">{stu.total_points}</td>
                    <td className="px-4 py-3">
                      {stu.practice_sessions} / {stu.mock_attempts} mocks
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => toggleStudent(stu.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                          stu.is_active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {stu.is_active ? t("செயலில்", "Active") : t("முடக்கம்", "Inactive")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppLayout>
  );
};
