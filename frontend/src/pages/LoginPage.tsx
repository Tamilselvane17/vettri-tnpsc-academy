import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, GraduationCap, Lock, Mail, ShieldCheck } from "lucide-react";
import { ApiError } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useLang } from "../context/LanguageContext";
import { playLoginSuccessSound } from "../utils/soundEffects";

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [needs2FA, setNeeds2FA] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const user = await login(email, password, needs2FA ? otpCode : undefined);
      playLoginSuccessSound();
      navigate(user.role === "admin" ? "/admin/dashboard" : "/dashboard");
    } catch (err) {
      if (err instanceof ApiError && err.requires2FA) {
        setNeeds2FA(true);
      }
      setError(err instanceof Error ? err.message : t("உள்நுழைவு தோல்வியடைந்தது.", "Login failed."));
    } finally {
      setSubmitting(false);
    }
  };

  const fillStudentDemo = () => {
    setEmail("student@tamiltnpsc.academy");
    setPassword("Student@12345");
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] flex flex-col justify-center py-10 px-4 sm:px-6">
      <div className="max-w-md w-full mx-auto">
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
            {t("கணக்கில் உள்நுழையவும்", "Sign in to your account")}
          </h2>
          <p className="text-sm text-slate-600 mb-6">
            {t("மாணவர் மற்றும் நிர்வாகி உள்நுழைவு", "Student & Admin portal access")}
          </p>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                {t("மின்னஞ்சல்", "Email Address")}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tamilselvan@tamiltnpsc.academy"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm font-medium text-slate-700">
                  {t("கடவுச்சொல்", "Password")}
                </label>
                <Link to="/forgot-password" className="text-xs font-medium text-teal-700 hover:underline">
                  {t("கடவுச்சொல் மறந்துவிட்டதா?", "Forgot password?")}
                </Link>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                />
              </div>
            </div>

            {needs2FA && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  {t("2FA OTP குறியீடு (Authenticator App)", "2FA OTP Code (Authenticator App)")}
                </label>
                <div className="relative">
                  <ShieldCheck className="w-4 h-4 text-teal-600 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="6-digit code"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-teal-400 text-sm tracking-widest font-mono focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl bg-[#0F2342] text-white font-semibold text-sm hover:bg-[#16325C] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? t("உள்நுழைகிறது...", "Signing in...") : t("உள்நுழைக", "Login")}
            </button>
          </form>

          {import.meta.env.DEV && (
            <div className="mt-5 pt-5 border-t border-slate-100">
              <p className="text-xs text-slate-500 mb-2">
                {t("சோதனை மாணவர் கணக்கு (Dev Only):", "Demo Student Account (Dev Only):")}
              </p>
              <button
                type="button"
                onClick={fillStudentDemo}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {t("மாணவர் கணக்கு நிரப்பு", "Fill Student Demo")}
              </button>
            </div>
          )}

          <p className="mt-6 text-center text-sm text-slate-600">
            {t("புதிய மாணவரா?", "New student?")}{" "}
            <Link to="/register" className="text-teal-700 font-semibold hover:underline">
              {t("இங்கே பதிவு செய்யவும்", "Create an account")}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};
