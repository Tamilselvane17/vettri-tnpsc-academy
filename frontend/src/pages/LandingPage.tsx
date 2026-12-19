import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  ClipboardCheck,
  Globe,
  GraduationCap,
  LineChart,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { AnimatedCounter, Tilt3DCard } from "../components/Interactive3D";
import { useAuth } from "../context/AuthContext";
import { useLang } from "../context/LanguageContext";

const SAMPLE_QUIZ = [
  {
    q: "‘தமிழுக்கும் அமுதென்று பேர்’ எனப் பாடிய கவிஞர் யார்?",
    opts: ["பாரதியார்", "பாரதிதாசன்", "நாமக்கல் கவிஞர்", "வாணிதாசன்"],
    answer: 1,
    exp: "6-ஆம் வகுப்பு தமிழ் இயல் 1 — பாவேந்தர் பாரதிதாசன்.",
  },
  {
    q: "‘யாதும் ஊரே யாவரும் கேளிர்’ என்ற புறநானூற்றுப் பாடலைப் பாடியவர்?",
    opts: ["கணியன் பூங்குன்றனார்", "கபிலர்", "ஔவையார்", "நக்கீரர்"],
    answer: 0,
    exp: "புறநானூறு 192 — கணியன் பூங்குன்றனார்.",
  },
  {
    q: "திருக்குறளில் உள்ள மொத்த அதிகாரங்கள் எத்தனை?",
    opts: ["108", "125", "133", "150"],
    answer: 2,
    exp: "அறம் (38) + பொருள் (70) + இன்பம் (25) = 133 அதிகாரங்கள்.",
  },
];

export const LandingPage: React.FC = () => {
  const { user } = useAuth();
  const { lang, toggleLang, t } = useLang();
  const [sampleIdx, setSampleIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);

  const currentSample = SAMPLE_QUIZ[sampleIdx];

  const features = [
    {
      icon: BookOpen,
      badge: "6–10 சமச்சீர்",
      title: t("6 முதல் 10-ஆம் வகுப்பு பாடநூல்கள்", "6th to 10th Standard Textbooks"),
      desc: t(
        "இயல் வாரியான வாசிப்பு, HD அசல் புத்தகப் பக்கம் & OCR தேடல் வசதி.",
        "Chapter-wise reading, HD original book pages & instant Tamil search."
      ),
    },
    {
      icon: BrainCircuit,
      badge: "RAG Grounded",
      title: t("AI வினா உருவாக்கி (RAG)", "Grounded AI Question Engine"),
      desc: t(
        "பதிவேற்றப்பட்ட பாடநூல் பக்க எண் ஆதாரத்துடன் மட்டுமே வினாக்கள் & விளக்கங்கள்.",
        "Questions and Tamil explanations strictly grounded in textbook page citations."
      ),
    },
    {
      icon: ClipboardCheck,
      badge: "Exam Simulator",
      title: t("தினசரி பயிற்சி & மாதிரித் தேர்வு", "Daily Practice & Mock Tests"),
      desc: t(
        "இயல், வகுப்பு, பிரிவு, முந்தைய ஆண்டு & முழு நீள TNPSC தேர்வுகள்.",
        "Chapter, Class, Subject, PYQ & Full-length timed TNPSC exam simulator."
      ),
    },
    {
      icon: LineChart,
      badge: "3D Flashcards",
      title: t("திறன் பகுப்பாய்வு & திருப்புதல்", "Analytics & 3D Spaced Revision"),
      desc: t(
        "பலவீனமான தலைப்புகள், 3D திருப்புதல் அட்டைகள் & தொடர் கற்றல் பதக்கங்கள்.",
        "Track accuracy trends, 3D flip flashcards, streaks & weekly leaderboard."
      ),
    },
  ];

  const nextQuestion = () => {
    setSelectedOpt(null);
    setSampleIdx((i) => (i + 1) % SAMPLE_QUIZ.length);
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-slate-900 relative overflow-hidden">
      {/* Ambient 3D Gradient Orbs */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-28 -right-24 w-96 h-96 rounded-full bg-teal-300/25 blur-3xl animate-float-slow"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute top-64 -left-32 w-80 h-80 rounded-full bg-amber-200/30 blur-3xl animate-float-3d"
      />

      {/* Top Navbar */}
      <header className="glass-surface border-b border-slate-200/80 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0F2342] to-teal-700 text-white flex items-center justify-center shadow-md shadow-[#0F2342]/20">
              <GraduationCap className="w-6 h-6 text-teal-300" />
            </div>
            <div>
              <h1 className="font-tamil-display font-bold text-base sm:text-lg text-[#0F2342]">
                தமிழ் TNPSC Academy
              </h1>
              <p className="font-tamil-quote text-xs text-teal-700 font-medium hidden sm:block">
                படி | பயிற்சி செய் | முன்னேறு | வெற்றி பெறு
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              onClick={toggleLang}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer transition-colors"
            >
              <Globe className="w-4 h-4 text-teal-700" />
              {lang === "ta" ? "English" : "தமிழ்"}
            </button>

            {user ? (
              <Link
                to={user.role === "admin" ? "/admin/dashboard" : "/dashboard"}
                className="btn-3d inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F2342] text-white text-sm font-semibold"
              >
                {t("என் பலகைக்குச் செல்", "Go to Dashboard")}
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-3.5 py-2 rounded-xl text-sm font-semibold text-[#0F2342] hover:bg-slate-100 transition-colors"
                >
                  {t("உள்நுழைக", "Login")}
                </Link>
                <Link
                  to="/register"
                  className="btn-3d px-4 py-2 rounded-xl bg-teal-700 text-white text-sm font-semibold"
                >
                  {t("புதிய பதிவு", "Register")}
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6 animate-fade-up">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-gradient-to-r from-teal-50 to-emerald-50 border border-teal-200 text-teal-800 text-xs sm:text-sm font-semibold shadow-xs">
              <Sparkles className="w-4 h-4 text-teal-600" />
              {t("TNPSC Group I, II, IIA, IV & VAO தேர்வுத் தயாரிப்பு தளம்", "Complete TNPSC Tamil Exam Preparation Platform")}
            </span>

            <h2 className="font-tamil-display text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#0F2342] leading-[1.28]">
              {t(
                "தமிழ் பாடநூல்கள் & AI துணையுடன் TNPSC வெற்றியை உறுதி செய்யுங்கள்",
                "Master TNPSC Tamil with Textbooks, PYQs & Grounded AI"
              )}
            </h2>

            <p className="font-tamil-quote text-lg sm:text-xl text-teal-800 bg-teal-50/70 border-l-4 border-teal-600 pl-4 py-2 rounded-r-xl">
              “கற்க கசடறக் கற்பவை கற்றபின் நிற்க அதற்குத் தக”
            </p>

            <p className="text-base sm:text-lg text-slate-600 tamil-leading max-w-2xl">
              {t(
                "6 முதல் 10-ஆம் வகுப்பு தமிழ் பாடநூல்கள் மற்றும் கடந்த 10+ ஆண்டு வினாத்தாள்களின் அடிப்படையில் இயல் வாரியான பயிற்சி, நேரடி மாதிரித் தேர்வுகள் & 3D திருப்புதல் மையம்.",
                "Practice chapter-wise from 6th–10th Tamil textbooks, solve 10+ years of previous papers, take timed mock tests, and master topics with 3D flashcards."
              )}
            </p>

            <div className="flex flex-wrap gap-3.5 pt-1">
              <Link
                to="/register"
                className="btn-3d inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#0F2342] to-[#1E427A] text-white font-semibold"
              >
                {t("இப்போதே தொடங்கவும்", "Start Preparing Free")}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="card-3d inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white border border-slate-300 text-slate-800 font-semibold"
              >
                {t("மாணவர் / நிர்வாகி உள்நுழைவு", "Student / Admin Login")}
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-5 border-t border-slate-200/80 max-w-xl">
              <div className="card-3d bg-white/80 rounded-xl p-3 border border-slate-200/70">
                <p className="text-2xl font-bold text-[#0F2342]">
                  <AnimatedCounter value={60} suffix="+" />
                </p>
                <p className="text-xs text-slate-600 mt-0.5">{t("சமச்சீர் வினாக்கள்", "Published Questions")}</p>
              </div>
              <div className="card-3d bg-white/80 rounded-xl p-3 border border-slate-200/70">
                <p className="text-2xl font-bold text-teal-700">
                  <AnimatedCounter value={12} suffix="+" />
                </p>
                <p className="text-xs text-slate-600 mt-0.5">{t("மாதிரித் தேர்வுகள்", "Mock Test Series")}</p>
              </div>
              <div className="card-3d bg-white/80 rounded-xl p-3 border border-slate-200/70">
                <p className="text-2xl font-bold text-[#0F2342]">
                  <AnimatedCounter value={100} suffix="%" />
                </p>
                <p className="text-xs text-slate-600 mt-0.5">{t("ஆதாரத்துடன் கூடிய AI", "Source-Grounded AI")}</p>
              </div>
            </div>
          </div>

          {/* Interactive 3D Hero Live Quiz Showcase */}
          <div className="lg:col-span-5 relative">
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold shadow-md absolute -top-4 right-4 z-20 animate-float-3d">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-700" />
              {t("நேரடி மாதிரி வினா", "Try Live Sample")}
            </div>

            <Tilt3DCard
              intensity={7}
              className="bg-white rounded-3xl border border-slate-200 shadow-xl shadow-[#0F2342]/10 p-6 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700 bg-teal-50 px-2.5 py-1 rounded-full">
                    {t("உடனடிப் பயிற்சி", "Interactive Preview")} · {sampleIdx + 1}/{SAMPLE_QUIZ.length}
                  </span>
                  <h3 className="font-tamil-display text-base font-bold text-[#0F2342] mt-2 tamil-leading">
                    {currentSample.q}
                  </h3>
                </div>
              </div>

              <div className="space-y-2.5">
                {currentSample.opts.map((opt, idx) => {
                  const answered = selectedOpt !== null;
                  const isCorrect = idx === currentSample.answer;
                  const isChosen = idx === selectedOpt;
                  let style = "bg-slate-50 border-slate-200 hover:border-teal-500 hover:bg-teal-50/50 text-slate-800";
                  if (answered) {
                    if (isCorrect) style = "bg-emerald-50 border-emerald-500 text-emerald-900 font-semibold";
                    else if (isChosen) style = "bg-rose-50 border-rose-400 text-rose-900";
                    else style = "bg-slate-50 border-slate-200 text-slate-400";
                  }
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={answered}
                      onClick={() => setSelectedOpt(idx)}
                      className={`w-full text-left px-4 py-2.5 rounded-xl border text-sm transition-all flex items-center justify-between gap-2 cursor-pointer ${style}`}
                    >
                      <span>
                        <strong className="mr-2 font-mono-num">{String.fromCharCode(65 + idx)}.</strong>
                        {opt}
                      </span>
                      {answered && isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                      {answered && isChosen && !isCorrect && <XCircle className="w-4 h-4 text-rose-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {selectedOpt !== null ? (
                <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-950 space-y-2 animate-fade-up">
                  <p className="tamil-leading">{currentSample.exp}</p>
                  <button
                    type="button"
                    onClick={nextQuestion}
                    className="inline-flex items-center gap-1.5 font-semibold text-teal-800 hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {t("அடுத்த மாதிரி வினா →", "Try Next Question →")}
                  </button>
                </div>
              ) : (
                <p className="text-xs text-slate-500 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                  {t("சரியான விடையைத் தேர்ந்தெடுத்துப் பாருங்கள்.", "Click an option to test instant Tamil feedback.")}
                </p>
              )}
            </Tilt3DCard>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <Tilt3DCard
                key={f.title}
                intensity={6}
                className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs hover:shadow-lg transition-shadow"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-teal-50 to-emerald-100 text-teal-700 flex items-center justify-center shadow-inner">
                    <Icon className="w-6 h-6" />
                  </div>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {f.badge}
                  </span>
                </div>
                <h3 className="font-tamil-display font-bold text-[#0F2342] text-base mb-2">{f.title}</h3>
                <p className="text-sm text-slate-600 tamil-leading">{f.desc}</p>
              </Tilt3DCard>
            );
          })}
        </div>
      </section>
    </div>
  );
};
