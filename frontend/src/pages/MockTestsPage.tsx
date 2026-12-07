import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ClipboardCheck, Clock, Play, Plus, X } from "lucide-react";
import { apiRequest } from "../api/client";
import { AppLayout } from "../components/Layout";
import { useAuth } from "../context/AuthContext";
import { useLang } from "../context/LanguageContext";

interface MockTestItem {
  id: number;
  title_ta: string;
  description_ta: string | null;
  test_category: string;
  total_questions: number;
  max_marks: number;
  duration_minutes: number;
  marks_per_question: number;
  negative_marks_per_wrong: number;
}

export const MockTestsPage: React.FC = () => {
  const { user } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();

  const [tests, setTests] = useState<MockTestItem[]>([]);
  const [category, setCategory] = useState("all");
  const [showCreate, setShowCreate] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    title_ta: "",
    test_category: "custom",
    total_questions: 10,
    duration_minutes: 15,
    marks_per_question: 1.5,
    negative_marks_per_wrong: 0,
  });

  const loadTests = async () => {
    const url = category === "all" ? "/mock-tests" : `/mock-tests?test_category=${category}`;
    const data = await apiRequest<MockTestItem[]>(url);
    setTests(data);
  };

  useEffect(() => {
    loadTests().catch((e) => setError(e instanceof Error ? e.message : "Load failed"));
  }, [category]);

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
        body: JSON.stringify({ ...form, is_published: true }),
      });
      setShowCreate(false);
      await loadTests();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create mock test");
    }
  };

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
              {cat}
            </button>
          ))}
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {error}
          </div>
        )}

        {tests.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
            {t("இந்தப் பிரிவில் இன்னும் மாதிரித் தேர்வுகள் வெளியிடப்படவில்லை.", "No mock tests published in this category yet.")}
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {tests.map((test) => (
              <div key={test.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
                <div>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-50 text-teal-800 border border-teal-200">
                    {test.test_category}
                  </span>
                  <h3 className="font-bold text-[#0F2342] text-base mt-2.5">{test.title_ta}</h3>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600">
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
                </div>
                <button
                  onClick={() => handleStartTest(test.id)}
                  className="mt-5 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#0F2342] text-white text-sm font-semibold hover:bg-[#16325C] cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  {t("தேர்வைத் தொடங்கு", "Start Mock Test")}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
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
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">Category</label>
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
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Negative Marks per Wrong Answer</label>
              <input
                type="number"
                step="0.25"
                min="0"
                value={form.negative_marks_per_wrong}
                onChange={(e) => setForm({ ...form, negative_marks_per_wrong: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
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
