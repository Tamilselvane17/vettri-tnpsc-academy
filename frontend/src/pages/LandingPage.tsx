import React from "react";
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
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useLang } from "../context/LanguageContext";

export const LandingPage: React.FC = () => {
  const { user } = useAuth();
  const { lang, toggleLang, t } = useLang();

  const features = [
    {
      icon: BookOpen,
      title: t("6 முதல் 10-ஆம் வகுப்பு பாடநூல்கள்", "6th to 10th Standard Textbooks"),
      desc: t(
        "அதிகாரப்பூர்வ சமச்சீர் தமிழ் பாடநூல்கள் இயல் வாரியாகவும் பக்க எண்ணுடனும் தேடும் வசதி.",
        "Chapter-wise & page-indexed Tamil textbooks with fast semantic & keyword search."
      ),
    },
    {
      icon: BrainCircuit,
      title: t("AI வினா உருவாக்கி (RAG)", "Grounded AI Question Engine"),
      desc: t(
        "பதிவேற்றப்பட்ட பாடநூல் ஆதாரங்களின் அடிப்படையில் மட்டுமே வினாக்கள் & தமிழ் விளக்கங்கள்.",
        "Questions and Tamil explanations strictly grounded in uploaded textbooks & PYQs."
      ),
    },
    {
      icon: ClipboardCheck,
      title: t("தினசரி பயிற்சி & மாதிரித் தேர்வு", "Daily Practice & Mock Tests"),
      desc: t(
        "10 & 20 வினா தினசரி சவால்கள், நேரக்கட்டுப்பாடு மற்றும் முந்தைய ஆண்டு வினாத்தாள்கள்.",
        "Daily 10/20 challenges, timed TNPSC exam simulator, and 10-year previous papers."
      ),
    },
    {
      icon: LineChart,
      title: t("திறன் பகுப்பாய்வு & திருப்புதல்", "Performance Analytics & Revision"),
      desc: t(
        "பலவீனமான தலைப்புகளைக் கண்டறிந்து தனிப்பயனாக்கப்பட்ட தமிழ் பரிந்துரைகள்.",
        "Track chapter accuracy, streaks, wrong-answer notebook, and spaced repetition."
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-slate-900">
      {/* Top Navbar */}
      <header className="bg-white/90 backdrop-blur border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0F2342] text-white flex items-center justify-center">
              <GraduationCap className="w-6 h-6 text-teal-400" />
            </div>
            <div>
              <h1 className="font-bold text-base sm:text-lg text-[#0F2342]">தமிழ் TNPSC Academy</h1>
              <p className="text-[11px] text-teal-700 font-medium hidden sm:block">
                படி | பயிற்சி செய் | முன்னேறு | வெற்றி பெறு
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              onClick={toggleLang}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Globe className="w-4 h-4 text-teal-700" />
              {lang === "ta" ? "English" : "தமிழ்"}
            </button>

            {user ? (
              <Link
                to={user.role === "admin" ? "/admin/documents" : "/dashboard"}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F2342] text-white text-sm font-semibold hover:bg-[#16325C] transition-colors"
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
                  className="px-4 py-2 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors shadow-sm"
                >
                  {t("புதிய பதிவு", "Register")}
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
        <div className="grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs sm:text-sm font-semibold">
              <ShieldCheck className="w-4 h-4 text-teal-700" />
              {t("TNPSC Group I, II, IIA, IV & VAO தேர்வுத் தயாரிப்பு தளம்", "Complete TNPSC Tamil Exam Preparation Platform")}
            </span>

            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-[#0F2342] leading-tight tamil-leading">
              {t(
                "தமிழ் பாடநூல்கள் & AI துணையுடன் TNPSC வெற்றியை உறுதி செய்யுங்கள்",
                "Master TNPSC Tamil with Textbooks, PYQs & Grounded AI"
              )}
            </h2>

            <p className="text-base sm:text-lg text-slate-600 tamil-leading max-w-2xl">
              {t(
                "6 முதல் 10-ஆம் வகுப்பு தமிழ் பாடநூல்கள் மற்றும் கடந்த 10 ஆண்டு வினாத்தாள்களின் அடிப்படையில் இயல் வாரியான பயிற்சி, தினசரி மாதிரித் தேர்வுகள் மற்றும் தனிப்பயன் திறன் பகுப்பாய்வு.",
                "Practice chapter-wise from 6th–10th Tamil textbooks, solve 10 years of previous papers, take customizable mock tests, and get personalized Tamil study recommendations."
              )}
            </p>

            <div className="flex flex-wrap gap-3.5 pt-2">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#0F2342] text-white font-semibold hover:bg-[#16325C] transition-colors shadow-sm"
              >
                {t("இப்போதே தொடங்கவும்", "Start Preparing Free")}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white border border-slate-300 text-slate-800 font-semibold hover:bg-slate-50 transition-colors"
              >
                {t("மாணவர் / நிர்வாகி உள்நுழைவு", "Student / Admin Login")}
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-200 max-w-lg">
              <div>
                <p className="text-2xl font-bold text-[#0F2342]">6 - 10</p>
                <p className="text-xs text-slate-600">{t("வகுப்பு தமிழ் நூல்கள்", "Std Tamil Books")}</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-teal-700">10+</p>
                <p className="text-xs text-slate-600">{t("ஆண்டு வினாத்தாள்கள்", "Years PYQ Archive")}</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-[#0F2342]">100%</p>
                <p className="text-xs text-slate-600">{t("ஆதாரத்துடன் கூடிய AI", "Source-Grounded AI")}</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs font-semibold text-teal-700 uppercase tracking-wide">
                    {t("முதன்மைத் தத்துவம்", "Core Promise")}
                  </p>
                  <h3 className="text-lg font-bold text-[#0F2342] mt-1">
                    படி | பயிற்சி செய் | முன்னேறு | வெற்றி பெறு
                  </h3>
                </div>
              </div>

              <ul className="space-y-3.5 text-sm text-slate-700">
                {[
                  t("எளிய, புரிந்துகொள்ளக்கூடிய தமிழ் வழி கற்றல் அனுபவம்", "Simple, clear Tamil-first learning experience"),
                  t("பாடநூல் பக்க எண் & இயல் ஆதாரத்துடன் வினாக்கள்", "Verified textbook page & chapter citations"),
                  t("தினசரி இலக்கு, தொடர் பயிற்சி (Streak) & தவறுகள் நோட்டு", "Daily goals, learning streaks & wrong-answer notebook"),
                  t("பாதுகாப்பான ஆவணப் பதிவேற்றம் & OCR உரைப் பிரித்தெடுத்தல்", "Secure PDF storage with Tamil OCR & vector indexing"),
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0 mt-0.5" />
                    <span className="tamil-leading">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs hover:shadow-md transition-shadow"
              >
                <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center mb-4">
                  <Icon className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-[#0F2342] text-base mb-2">{f.title}</h3>
                <p className="text-sm text-slate-600 tamil-leading">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
