import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, GraduationCap } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useLang } from "../context/LanguageContext";
import type { PreferredLanguage } from "../types";

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();

  const today = new Date().toISOString().split("T")[0];
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    target_exam: "TNPSC Group IV",
    daily_study_goal_minutes: 60,
    daily_question_goal: 20,
    preparation_start_date: today,
    preferred_language: "ta" as PreferredLanguage,
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await register(form);
      navigate("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("பதிவு தோல்வியடைந்தது.", "Registration failed."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] flex flex-col justify-center py-10 px-4 sm:px-6">
      <div className="max-w-xl w-full mx-auto">
        <Link to="/" className="flex items-center justify-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-xl bg-[#0F2342] text-white flex items-center justify-center">
            <GraduationCap className="w-6 h-6 text-teal-400" />
          </div>
          <div>
            <h1 className="font-bold text-xl text-[#0F2342]">தமிழ் TNPSC Academy</h1>
            <p className="text-xs text-teal-700">படி · பயிற்சி செய் · முன்னேறு · வெற்றி பெறு</p>
          </div>
        </Link>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
          <h2 className="text-xl font-bold text-[#0F2342] mb-1">
            {t("மாணவர் பதிவு", "Student Registration")}
          </h2>
          <p className="text-sm text-slate-600 mb-6">
            {t("உங்கள் TNPSC தயாரிப்பு பயணத்தைத் தொடங்குங்கள்", "Set your TNPSC exam goal and start practicing")}
          </p>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  {t("முழுப் பெயர்", "Full Name")}
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  placeholder={t("எ.கா: கவின் குமார்", "e.g. Kavin Kumar")}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  {t("மின்னஞ்சல்", "Email")}
                </label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="name@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  {t("கடவுச்சொல் (8+ எழுத்து, A-Z, a-z, 0-9)", "Password (8+ chars, A-Z, a-z, 0-9)")}
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  {t("இலக்கு TNPSC தேர்வு", "Target TNPSC Exam")}
                </label>
                <select
                  value={form.target_exam}
                  onChange={(e) => setForm({ ...form, target_exam: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:ring-2 focus:ring-teal-600 focus:outline-none"
                >
                  <option value="TNPSC Group IV">TNPSC Group IV & VAO</option>
                  <option value="TNPSC Group II / IIA">TNPSC Group II / IIA</option>
                  <option value="TNPSC Group I">TNPSC Group I</option>
                  <option value="TNPSC General Tamil">TNPSC General Tamil</option>
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  {t("தினசரி படிப்பு இலக்கு (நிமிடம்)", "Daily Goal (mins)")}
                </label>
                <input
                  type="number"
                  min={15}
                  max={480}
                  value={form.daily_study_goal_minutes}
                  onChange={(e) =>
                    setForm({ ...form, daily_study_goal_minutes: Number(e.target.value) })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  {t("தினசரி வினா இலக்கு", "Daily Questions")}
                </label>
                <input
                  type="number"
                  min={5}
                  max={200}
                  value={form.daily_question_goal}
                  onChange={(e) =>
                    setForm({ ...form, daily_question_goal: Number(e.target.value) })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  {t("தயாரிப்பு தொடங்கிய தேதி", "Start Date")}
                </label>
                <input
                  type="date"
                  value={form.preparation_start_date}
                  onChange={(e) => setForm({ ...form, preparation_start_date: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-teal-700 text-white font-semibold text-sm hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? t("பதிவு செய்கிறது...", "Creating account...") : t("கணக்கை உருவாக்கவும்", "Create Account")}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600">
            {t("ஏற்கனவே கணக்கு உள்ளதா?", "Already have an account?")}{" "}
            <Link to="/login" className="text-[#0F2342] font-semibold hover:underline">
              {t("உள்நுழையவும்", "Sign in")}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
