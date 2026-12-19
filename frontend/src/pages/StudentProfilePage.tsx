import React, { useState } from "react";
import { CheckCircle2, Copy, Lock, LogOut, Save, ShieldCheck, User as UserIcon } from "lucide-react";
import { apiRequest, setStoredTokens } from "../api/client";
import { AppLayout } from "../components/Layout";
import { useAuth } from "../context/AuthContext";
import { useLang } from "../context/LanguageContext";
import type { PreferredLanguage, User } from "../types";

export const StudentProfilePage: React.FC = () => {
  const { user, refreshProfile, logoutAll } = useAuth();
  const { t, setLang } = useLang();

  const [fullName, setFullName] = useState(user?.full_name || "");
  const [targetExam, setTargetExam] = useState(user?.student_profile?.target_exam || "TNPSC Group IV");
  const [dailyMinutes, setDailyMinutes] = useState(
    user?.student_profile?.daily_study_goal_minutes || 60
  );
  const [dailyQuestions, setDailyQuestions] = useState(
    user?.student_profile?.daily_question_goal || 20
  );
  const [startDate, setStartDate] = useState(
    user?.student_profile?.preparation_start_date || new Date().toISOString().split("T")[0]
  );
  const [preferredLang, setPreferredLang] = useState<PreferredLanguage>(
    user?.student_profile?.preferred_language || "ta"
  );
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [error, setError] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwdMsg, setPwdMsg] = useState("");
  const [pwdError, setPwdError] = useState("");
  const [changingPwd, setChangingPwd] = useState(false);

  const [totpSecret, setTotpSecret] = useState("");
  const [totpUri, setTotpUri] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [disablePwd, setDisablePwd] = useState("");
  const [secMsg, setSecMsg] = useState("");
  const [secError, setSecError] = useState("");
  const [secBusy, setSecBusy] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMsg("");
    setPwdError("");
    setChangingPwd(true);
    try {
      const res = await apiRequest<{ message: string; access_token?: string; refresh_token?: string }>(
        "/auth/change-password",
        {
          method: "POST",
          body: JSON.stringify({
            current_password: currentPassword,
            new_password: newPassword,
          }),
        }
      );
      if (res.access_token && res.refresh_token) {
        setStoredTokens(res.access_token, res.refresh_token);
      }
      setPwdMsg(res.message);
      setCurrentPassword("");
      setNewPassword("");
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : "Password change failed");
    } finally {
      setChangingPwd(false);
    }
  };

  const handleSetup2FA = async () => {
    setSecMsg("");
    setSecError("");
    setSecBusy(true);
    try {
      const res = await apiRequest<{ secret: string; otpauth_uri: string }>("/auth/2fa/setup", {
        method: "POST",
      });
      setTotpSecret(res.secret);
      setTotpUri(res.otpauth_uri);
    } catch (err) {
      setSecError(err instanceof Error ? err.message : "2FA setup failed");
    } finally {
      setSecBusy(false);
    }
  };

  const handleEnable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecMsg("");
    setSecError("");
    setSecBusy(true);
    try {
      const res = await apiRequest<{ message: string; access_token?: string; refresh_token?: string }>(
        "/auth/2fa/enable",
        {
          method: "POST",
          body: JSON.stringify({ otp_code: totpCode }),
        }
      );
      if (res.access_token && res.refresh_token) {
        setStoredTokens(res.access_token, res.refresh_token);
      }
      setTotpSecret("");
      setTotpUri("");
      setTotpCode("");
      setSecMsg(res.message);
      await refreshProfile();
    } catch (err) {
      setSecError(err instanceof Error ? err.message : "2FA verification failed");
    } finally {
      setSecBusy(false);
    }
  };

  const handleDisable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecMsg("");
    setSecError("");
    setSecBusy(true);
    try {
      const res = await apiRequest<{ message: string; access_token?: string; refresh_token?: string }>(
        "/auth/2fa/disable",
        {
          method: "POST",
          body: JSON.stringify({ current_password: disablePwd, otp_code: totpCode }),
        }
      );
      if (res.access_token && res.refresh_token) {
        setStoredTokens(res.access_token, res.refresh_token);
      }
      setDisablePwd("");
      setTotpCode("");
      setSecMsg(res.message);
      await refreshProfile();
    } catch (err) {
      setSecError(err instanceof Error ? err.message : "Failed to disable 2FA");
    } finally {
      setSecBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg("");
    setError("");
    try {
      await apiRequest<User>("/auth/me", {
        method: "PATCH",
        body: JSON.stringify({
          full_name: fullName,
          target_exam: targetExam,
          daily_study_goal_minutes: dailyMinutes,
          daily_question_goal: dailyQuestions,
          preparation_start_date: startDate,
          preferred_language: preferredLang,
        }),
      });
      setLang(preferredLang);
      await refreshProfile();
      setSavedMsg(t("சுயவிவரம் வெற்றிகரமாகப் புதுப்பிக்கப்பட்டது.", "Profile updated successfully."));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppLayout>
      <div className="max-w-2xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2342] flex items-center gap-2.5">
            <UserIcon className="w-6 h-6 text-teal-700" />
            {t("என் சுயவிவரம்", "My Profile")}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {t("உங்கள் இலக்கு தேர்வு மற்றும் தினசரி படிப்பு இலக்குகளை நிர்வகிக்கவும்.", "Manage your target TNPSC exam and daily study preferences.")}
          </p>
        </div>

        <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
          {savedMsg && (
            <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{savedMsg}</span>
            </div>
          )}
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              {error}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {t("பெயர்", "Full Name")}
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {t("மின்னஞ்சல்", "Email")}
              </label>
              <input
                type="email"
                disabled
                value={user?.email || ""}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-500 text-sm"
              />
            </div>
          </div>

          {user?.role === "student" && (
            <>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    {t("இலக்கு TNPSC தேர்வு", "Target TNPSC Exam")}
                  </label>
                  <select
                    value={targetExam}
                    onChange={(e) => setTargetExam(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="TNPSC Group IV">TNPSC Group IV & VAO</option>
                    <option value="TNPSC Group II / IIA">TNPSC Group II / IIA</option>
                    <option value="TNPSC Group I">TNPSC Group I</option>
                    <option value="TNPSC General Tamil">TNPSC General Tamil</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    {t("தயாரிப்பு தொடங்கிய தேதி", "Preparation Start Date")}
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    {t("தினசரி படிப்பு (நிமிடம்)", "Daily Study Goal (mins)")}
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={480}
                    value={dailyMinutes}
                    onChange={(e) => setDailyMinutes(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    {t("தினசரி வினா இலக்கு", "Daily Question Goal")}
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={200}
                    value={dailyQuestions}
                    onChange={(e) => setDailyQuestions(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    {t("முதன்மை மொழி", "Preferred Language")}
                  </label>
                  <select
                    value={preferredLang}
                    onChange={(e) => setPreferredLang(e.target.value as PreferredLanguage)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="ta">தமிழ் (Tamil)</option>
                    <option value="en">English</option>
                  </select>
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F2342] text-white text-sm font-semibold hover:bg-[#16325C] cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? t("சேமிக்கிறது...", "Saving...") : t("மாற்றங்களைச் சேமி", "Save Changes")}
          </button>
        </form>

        {/* Change Password Section (Admin & Student) */}
        <form onSubmit={handleChangePassword} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <h2 className="font-bold text-[#0F2342] text-base flex items-center gap-2">
            <Lock className="w-4 h-4 text-teal-700" />
            {t("கடவுச்சொல் மாற்று", "Change Password")}
          </h2>
          {pwdMsg && (
            <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-sm">
              {pwdMsg}
            </div>
          )}
          {pwdError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              {pwdError}
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {t("தற்போதைய கடவுச்சொல்", "Current Password")}
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {t("புதிய கடவுச்சொல் (குறைந்தது 8 எழுத்து)", "New Password (min 8 chars)")}
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={changingPwd}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            {changingPwd ? t("மாற்றுகிறது...", "Updating...") : t("கடவுச்சொல்லை மாற்று", "Update Password")}
          </button>
        </form>

        {/* Account Security: 2FA & Active Sessions */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-[#0F2342] text-base flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-teal-700" />
                {t("இரண்டு-படி சரிபார்ப்பு (2FA) & அமர்வுகள்", "Two-Factor Authentication (2FA) & Sessions")}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {t(
                  "நிர்வாகி மற்றும் பயனர் கணக்கிற்கு கூடுதல் பாதுகாப்பு.",
                  "Extra login protection using Google Authenticator / Authy."
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={logoutAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              {t("அனைத்து சாதனங்களிலிருந்தும் வெளியேறு", "Log out all devices")}
            </button>
          </div>

          {secMsg && (
            <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-sm">
              {secMsg}
            </div>
          )}
          {secError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              {secError}
            </div>
          )}

          {!user?.totp_enabled ? (
            !totpSecret ? (
              <button
                type="button"
                disabled={secBusy}
                onClick={handleSetup2FA}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F2342] text-white text-xs font-semibold hover:bg-[#16325C] cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                {t("2FA பாதுகாப்பை இயக்கு", "Enable 2FA Protection")}
              </button>
            ) : (
              <form onSubmit={handleEnable2FA} className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-700">
                  {t(
                    "இந்த ரகசிய விசையை Google Authenticator / Authy-இல் சேர்த்து 6 இலக்கக் குறியீட்டை உள்ளிடவும்:",
                    "Add this setup key to Google Authenticator / Authy, then enter the 6-digit code:"
                  )}
                </p>
                <div className="flex items-center gap-2">
                  <code className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-mono text-[#0F2342] select-all">
                    {totpSecret}
                  </code>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(totpSecret)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {t("நகலெடு", "Copy")}
                  </button>
                </div>
                {totpUri && (
                  <p className="text-[11px] text-slate-500 break-all font-mono">{totpUri}</p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="6-digit OTP"
                    className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono w-40"
                  />
                  <button
                    type="submit"
                    disabled={secBusy}
                    className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
                  >
                    {t("சரிபார்த்து இயக்கு", "Verify & Enable")}
                  </button>
                </div>
              </form>
            )
          ) : (
            <form onSubmit={handleDisable2FA} className="space-y-3 p-4 rounded-xl bg-teal-50/50 border border-teal-200">
              <p className="text-xs font-semibold text-teal-800">
                {t("2FA பாதுகாப்பு இயக்கப்பட்டுள்ளது.", "2FA protection is active on this account.")}
              </p>
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="password"
                  required
                  value={disablePwd}
                  onChange={(e) => setDisablePwd(e.target.value)}
                  placeholder={t("தற்போதைய கடவுச்சொல்", "Current password")}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
                  placeholder={t("6 இலக்க OTP", "6-digit OTP")}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono bg-white"
                />
              </div>
              <button
                type="submit"
                disabled={secBusy}
                className="px-4 py-2 rounded-xl border border-rose-300 text-rose-700 text-xs font-semibold hover:bg-rose-50 cursor-pointer"
              >
                {t("2FA முடக்கு", "Disable 2FA")}
              </button>
            </form>
          )}
        </div>
      </div>
    </AppLayout>
  );
};
