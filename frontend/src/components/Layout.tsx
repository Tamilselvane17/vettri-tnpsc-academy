import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  BrainCircuit,
  CalendarDays,
  ClipboardCheck,
  FileText,
  FileUp,
  Globe,
  GraduationCap,
  LayoutDashboard,
  LineChart,
  LogOut,
  Menu,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trophy,
  User as UserIcon,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useLang } from "../context/LanguageContext";

export const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();
  const { lang, toggleLang, t } = useLang();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isAdmin = user?.role === "admin";

  const navItems = isAdmin
    ? [
        {
          to: "/admin/dashboard",
          label: t("நிர்வாகி முகப்பு", "Admin Dashboard"),
          icon: LayoutDashboard,
        },
        {
          to: "/admin/documents",
          label: t("ஆவணப் பதிவேற்றம்", "Document Upload"),
          icon: FileUp,
        },
        {
          to: "/admin/questions",
          label: t("AI வினா மேலாண்மை", "Question Management"),
          icon: BrainCircuit,
        },
        {
          to: "/mock-tests",
          label: t("மாதிரித் தேர்வுகள்", "Mock Tests"),
          icon: ClipboardCheck,
        },
        {
          to: "/important-pdfs",
          label: t("முக்கிய PDF-கள்", "Important PDFs"),
          icon: FileText,
        },
        {
          to: "/profile",
          label: t("சுயவிவரம்", "Profile"),
          icon: UserIcon,
        },
      ]
    : [
        {
          to: "/dashboard",
          label: t("முகப்புப் பலகை", "Student Dashboard"),
          icon: LayoutDashboard,
        },
        {
          to: "/practice",
          label: t("தினசரி பயிற்சி", "Daily Practice"),
          icon: Sparkles,
        },
        {
          to: "/mock-tests",
          label: t("மாதிரித் தேர்வுகள்", "Mock Tests"),
          icon: ClipboardCheck,
        },
        {
          to: "/important-pdfs",
          label: t("முக்கிய PDF-கள்", "Important PDFs"),
          icon: FileText,
        },
        {
          to: "/analytics",
          label: t("திறன் பகுப்பாய்வு", "Analytics"),
          icon: LineChart,
        },
        {
          to: "/revision",
          label: t("திருப்புதல் மையம்", "Revision Centre"),
          icon: RotateCcw,
        },
        {
          to: "/planner",
          label: t("படிப்புத் திட்டம்", "Study Planner"),
          icon: CalendarDays,
        },
        {
          to: "/leaderboard",
          label: t("தரவரிசை & பதக்கங்கள்", "Leaderboard"),
          icon: Trophy,
        },
        {
          to: "/profile",
          label: t("என் சுயவிவரம்", "My Profile"),
          icon: UserIcon,
        },
      ];

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-slate-900 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-72 md:flex-col bg-[#0F2342] text-white shrink-0">
        <div className="p-6 border-b border-white/10">
          <Link to={isAdmin ? "/admin/dashboard" : "/dashboard"} className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-400 to-teal-600 flex items-center justify-center shrink-0 shadow-lg shadow-teal-900/40">
              <GraduationCap className="w-6 h-6 text-white" />
            </div>
            <div>
              <p className="font-tamil-display font-bold text-base leading-tight tracking-tight">தமிழ் TNPSC Academy</p>
              <p className="font-tamil-quote text-xs text-teal-300 mt-0.5">படி · பயிற்சி செய் · வெற்றி பெறு</p>
            </div>
          </Link>
        </div>

        <div className="px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            {isAdmin ? (
              <ShieldCheck className="w-4 h-4 text-teal-400" />
            ) : (
              <UserIcon className="w-4 h-4 text-teal-400" />
            )}
            <span className="truncate font-medium text-white">{user?.full_name}</span>
            <span className="ml-auto px-2 py-0.5 rounded-full text-[11px] bg-white/10 text-teal-200">
              {isAdmin ? t("நிர்வாகி", "Admin") : t("மாணவர்", "Student")}
            </span>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            const isImportantNav = item.to === "/important-pdfs";
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
                  active
                    ? isImportantNav
                      ? "bg-gradient-to-r from-[#6D28D9] to-[#9D174D] text-white border border-amber-300 shadow-md"
                      : "bg-gradient-to-r from-teal-500 to-teal-600 text-white shadow-md shadow-teal-950/30 translate-x-0.5"
                    : isImportantNav
                    ? "bg-amber-400/15 text-amber-200 border border-amber-300/35 hover:bg-amber-400/25 hover:text-white"
                    : "text-slate-200 hover:bg-white/10 hover:text-white hover:translate-x-0.5"
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isImportantNav ? "text-amber-300" : ""}`} />
                <span className="truncate">{item.label}</span>
                {isImportantNav && (
                  <span className="ml-auto px-1.5 py-0.5 rounded bg-amber-300 text-[#3B0764] text-[10px] font-extrabold">
                    4 PDFs
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2">
          <button
            onClick={toggleLang}
            className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-sm bg-white/10 hover:bg-white/15 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-teal-300" />
              {t("மொழி", "Language")}
            </span>
            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-teal-600 text-white">
              {lang === "ta" ? "தமிழ்" : "ENG"}
            </span>
          </button>

          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-sm text-rose-200 hover:bg-rose-500/20 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{t("வெளியேறு", "Logout")}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="md:hidden bg-[#0F2342] text-white px-4 py-3 flex items-center justify-between sticky top-0 z-30">
        <Link to={isAdmin ? "/admin/dashboard" : "/dashboard"} className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-teal-600 flex items-center justify-center">
            <GraduationCap className="w-5 h-5" />
          </div>
          <span className="font-bold text-sm">தமிழ் TNPSC Academy</span>
        </Link>

        <div className="flex items-center gap-2">
          <button
            onClick={toggleLang}
            className="px-2.5 py-1 rounded-lg bg-white/10 text-xs font-medium cursor-pointer"
          >
            {lang === "ta" ? "தமிழ்" : "ENG"}
          </button>
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden bg-[#0F2342] text-white px-4 pb-4 space-y-1 border-b border-white/10">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm ${
                  active ? "bg-teal-600 text-white" : "text-slate-200"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm text-rose-200"
          >
            <LogOut className="w-4 h-4" />
            <span>{t("வெளியேறு", "Logout")}</span>
          </button>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto animate-fade-up">
        {children}
      </main>
    </div>
  );
};
