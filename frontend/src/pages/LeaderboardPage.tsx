import React, { useEffect, useState } from "react";
import { Award, Flame, Medal, Trophy } from "lucide-react";
import { apiRequest } from "../api/client";
import { AnimatedCounter, Tilt3DCard } from "../components/Interactive3D";
import { AppLayout } from "../components/Layout";
import { useLang } from "../context/LanguageContext";

interface LeaderboardEntry {
  rank: number;
  user_id: number;
  full_name: string;
  weekly_points: number;
  questions_attempted: number;
  accuracy_pct: number;
  streak_days: number;
  is_current_user: boolean;
}

interface BadgeItem {
  badge_code: string;
  title_ta: string;
  title_en: string;
  description_ta: string;
  points_awarded: number;
  is_unlocked: boolean;
}

export const LeaderboardPage: React.FC = () => {
  const { t } = useLang();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [badges, setBadges] = useState<BadgeItem[]>([]);
  const [stats, setStats] = useState({ total_points: 0, current_streak: 0, longest_streak: 0 });

  useEffect(() => {
    Promise.all([
      apiRequest<{ entries: LeaderboardEntry[] }>("/gamification/leaderboard"),
      apiRequest<{ total_points: number; current_streak: number; longest_streak: number; catalog: BadgeItem[] }>(
        "/gamification/achievements"
      ),
    ]).then(([lb, ach]) => {
      setEntries(lb.entries);
      setBadges(ach.catalog);
      setStats({
        total_points: ach.total_points,
        current_streak: ach.current_streak,
        longest_streak: ach.longest_streak,
      });
    });
  }, []);

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2342] flex items-center gap-2.5">
            <Trophy className="w-6 h-6 text-amber-500" />
            {t("வாராந்திர தரவரிசை & சாதனைகள்", "Weekly Leaderboard & Achievements")}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {t("தொடர் முயற்சி மற்றும் முன்னேற்றத்திற்குப் புள்ளிகள் & பதக்கங்கள்.", "Consistency-focused points, streaks, and milestone badges.")}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <Tilt3DCard className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <p className="text-xs text-slate-500">{t("மொத்த புள்ளிகள்", "Total Points")}</p>
            <p className="text-2xl font-bold text-[#0F2342] mt-1">
              <AnimatedCounter value={stats.total_points} />
            </p>
          </Tilt3DCard>
          <Tilt3DCard className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <p className="text-xs text-slate-500">{t("தற்போதைய தொடர்ச்சி", "Current Streak")}</p>
            <p className="text-2xl font-bold text-teal-700 mt-1 flex items-center gap-1.5">
              <Flame className="w-5 h-5 text-amber-500 animate-bounce" />
              <AnimatedCounter value={stats.current_streak} suffix="d" />
            </p>
          </Tilt3DCard>
          <Tilt3DCard className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
            <p className="text-xs text-slate-500">{t("நீண்ட தொடர்ச்சி", "Longest Streak")}</p>
            <p className="text-2xl font-bold text-[#0F2342] mt-1">
              <AnimatedCounter value={stats.longest_streak} suffix="d" />
            </p>
          </Tilt3DCard>
        </div>

        {/* Achievement Badges */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="font-bold text-[#0F2342] flex items-center gap-2">
            <Award className="w-5 h-5 text-teal-700" />
            {t("சாதனைப் பதக்கங்கள்", "Achievement Badges")}
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {badges.map((b) => (
              <div
                key={b.badge_code}
                className={`card-3d p-4 rounded-xl border ${
                  b.is_unlocked
                    ? "bg-gradient-to-br from-teal-50/90 to-emerald-50/60 border-teal-300 shadow-xs"
                    : "bg-slate-50 border-slate-200 opacity-65"
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <Medal className={`w-5 h-5 ${b.is_unlocked ? "text-amber-500" : "text-slate-400"}`} />
                  <span className="text-xs font-semibold text-teal-800">+{b.points_awarded} pts</span>
                </div>
                <p className="font-bold text-sm text-[#0F2342]">{b.title_ta}</p>
                <p className="text-xs text-slate-600 mt-1">{b.description_ta}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Weekly Leaderboard Table */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-bold text-[#0F2342]">{t("இந்த வாரத் தரவரிசை", "This Week's Standings")}</h2>
          </div>
          {entries.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              {t("இந்த வாரத் தரவரிசை இன்னும் காலியாக உள்ளது.", "Complete a practice session to appear on this week's leaderboard.")}
            </p>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">{t("மாணவர்", "Student")}</th>
                  <th className="px-4 py-3">{t("புள்ளிகள்", "Points")}</th>
                  <th className="px-4 py-3">{t("துல்லியம்", "Accuracy")}</th>
                  <th className="px-4 py-3">{t("தொடர்ச்சி", "Streak")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((entry) => (
                  <tr key={entry.user_id} className={entry.is_current_user ? "bg-teal-50/70 font-semibold" : ""}>
                    <td className="px-4 py-3">#{entry.rank}</td>
                    <td className="px-4 py-3 text-[#0F2342]">{entry.full_name}</td>
                    <td className="px-4 py-3 text-teal-700 font-bold">{entry.weekly_points}</td>
                    <td className="px-4 py-3">{entry.accuracy_pct}%</td>
                    <td className="px-4 py-3">{entry.streak_days}d</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AppLayout>
  );
};
