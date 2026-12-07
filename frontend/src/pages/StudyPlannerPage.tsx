import React, { useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, Circle, Pause, Play, Plus, Timer, Trash2 } from "lucide-react";
import { apiRequest } from "../api/client";
import { AppLayout } from "../components/Layout";
import { useLang } from "../context/LanguageContext";

interface StudyTask {
  id: number;
  plan_date: string;
  title_ta: string;
  task_type: string;
  target_minutes: number;
  target_questions: number;
  is_completed: boolean;
}

interface ChapterProgress {
  chapter_id: number;
  standard_class: number;
  textbook_title_ta: string;
  chapter_number: number;
  title_ta: string;
  start_page: number;
  end_page: number;
  is_completed: boolean;
}

export const StudyPlannerPage: React.FC = () => {
  const { t } = useLang();
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [chapters, setChapters] = useState<ChapterProgress[]>([]);
  const [viewMode, setViewMode] = useState<"daily" | "weekly" | "chapters">("daily");
  const [titleTa, setTitleTa] = useState("");
  const [planDate, setPlanDate] = useState(new Date().toISOString().split("T")[0]);
  const [targetMinutes, setTargetMinutes] = useState(30);

  // Study timer state
  const [timerRunning, setTimerRunning] = useState(false);
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [timerMsg, setTimerMsg] = useState("");

  const loadTasks = async () => {
    const [taskList, chapList] = await Promise.all([
      apiRequest<StudyTask[]>("/planner/tasks"),
      apiRequest<ChapterProgress[]>("/planner/chapters-progress"),
    ]);
    setTasks(taskList);
    setChapters(chapList);
  };

  useEffect(() => {
    loadTasks();
  }, []);

  useEffect(() => {
    if (!timerRunning) return;
    const interval = setInterval(() => setSecondsElapsed((s) => s + 1), 1000);
    return () => clearInterval(interval);
  }, [timerRunning]);

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleTa.trim()) return;
    await apiRequest("/planner/tasks", {
      method: "POST",
      body: JSON.stringify({
        title_ta: titleTa.trim(),
        plan_date: planDate,
        target_minutes: targetMinutes,
      }),
    });
    setTitleTa("");
    await loadTasks();
  };

  const toggleTask = async (task: StudyTask) => {
    await apiRequest(`/planner/tasks/${task.id}`, {
      method: "PATCH",
      body: JSON.stringify({ is_completed: !task.is_completed }),
    });
    await loadTasks();
  };

  const deleteTask = async (id: number) => {
    await apiRequest(`/planner/tasks/${id}`, { method: "DELETE" });
    await loadTasks();
  };

  const logTimerSession = async () => {
    const mins = Math.max(1, Math.round(secondsElapsed / 60));
    await apiRequest("/planner/log-session", {
      method: "POST",
      body: JSON.stringify({ minutes: mins }),
    });
    setTimerRunning(false);
    setSecondsElapsed(0);
    setTimerMsg(t(`${mins} நிமிடப் படிப்பு நேரம் பதிவு செய்யப்பட்டது!`, `Logged ${mins} study minutes!`));
  };

  const mm = String(Math.floor(secondsElapsed / 60)).padStart(2, "0");
  const ss = String(secondsElapsed % 60).padStart(2, "0");

  const markChapterDone = async (ch: ChapterProgress) => {
    await apiRequest("/planner/tasks", {
      method: "POST",
      body: JSON.stringify({
        title_ta: `${ch.standard_class}th · ${ch.title_ta}`,
        task_type: "chapter_study",
        chapter_id: ch.chapter_id,
        target_minutes: 45,
      }),
    }).then(async (created: any) => {
      await apiRequest(`/planner/tasks/${created.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_completed: true }),
      });
    });
    await loadTasks();
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#0F2342] flex items-center gap-2.5">
              <CalendarDays className="w-6 h-6 text-teal-700" />
              {t("தினசரி படிப்புத் திட்டம்", "Daily Study Planner")}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {t("தினசரி இலக்குகள், வாராந்திர அட்டவணை மற்றும் இயல் நிறைவு கண்காணிப்பு.", "Plan daily targets, weekly schedule, and chapter completion.")}
            </p>
          </div>
          <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1">
            <button
              onClick={() => setViewMode("daily")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                viewMode === "daily" ? "bg-[#0F2342] text-white" : "text-slate-600"
              }`}
            >
              {t("தினசரி பட்டியல்", "Daily Checklist")}
            </button>
            <button
              onClick={() => setViewMode("weekly")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                viewMode === "weekly" ? "bg-[#0F2342] text-white" : "text-slate-600"
              }`}
            >
              {t("வாராந்திர அட்டவணை", "Weekly View")}
            </button>
            <button
              onClick={() => setViewMode("chapters")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                viewMode === "chapters" ? "bg-[#0F2342] text-white" : "text-slate-600"
              }`}
            >
              {t("இயல் நிறைவு", "Chapters")} ({chapters.filter((c) => c.is_completed).length}/{chapters.length})
            </button>
          </div>
        </div>

        <div className="grid lg:grid-cols-12 gap-6">
          {/* Study Session Timer */}
          <div className="lg:col-span-4 bg-[#0F2342] text-white rounded-2xl p-6 flex flex-col justify-between space-y-5">
            <div>
              <p className="text-xs font-semibold text-teal-300 flex items-center gap-1.5">
                <Timer className="w-4 h-4" />
                {t("படிப்பு நேரக் கடிகாரம்", "Study Session Timer")}
              </p>
              <p className="text-4xl font-mono font-bold mt-4 tracking-wider">
                {mm}:{ss}
              </p>
              {timerMsg && <p className="text-xs text-teal-300 mt-2">{timerMsg}</p>}
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setTimerRunning(!timerRunning)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-sm font-semibold cursor-pointer"
              >
                {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {timerRunning ? t("நிறுத்து", "Pause") : t("தொடங்கு", "Start")}
              </button>
              <button
                disabled={secondsElapsed === 0}
                onClick={logTimerSession}
                className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-sm font-semibold disabled:opacity-40 cursor-pointer"
              >
                {t("சேமி", "Log")}
              </button>
            </div>
          </div>

          {/* Add Task + Checklist */}
          <div className="lg:col-span-8 space-y-4">
            <form onSubmit={handleAddTask} className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                required
                value={titleTa}
                onChange={(e) => setTitleTa(e.target.value)}
                placeholder={t("புதிய படிப்பு இலக்கு (எ.கா: 6-ஆம் வகுப்பு இயல் 2)", "New task (e.g. 6th Std Chapter 2)")}
                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="date"
                value={planDate}
                onChange={(e) => setPlanDate(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="number"
                min={5}
                max={300}
                value={targetMinutes}
                onChange={(e) => setTargetMinutes(Number(e.target.value))}
                className="w-20 px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2342] text-white text-sm font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {t("சேர்", "Add")}
              </button>
            </form>

            {viewMode === "chapters" ? (
              <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 max-h-[30rem] overflow-y-auto">
                {chapters.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">
                    {t("இயல்கள் இன்னும் சேர்க்கப்படவில்லை.", "No textbook chapters indexed yet.")}
                  </p>
                ) : (
                  chapters.map((ch) => (
                    <div key={ch.chapter_id} className="p-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#0F2342]">
                          {ch.standard_class}-ஆம் வகுப்பு · இயல் {ch.chapter_number}: {ch.title_ta}
                        </p>
                        <p className="text-xs text-slate-500">
                          {ch.textbook_title_ta} (p.{ch.start_page}–{ch.end_page})
                        </p>
                      </div>
                      {ch.is_completed ? (
                        <span className="px-3 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold">
                          {t("முடிந்தது", "Completed")}
                        </span>
                      ) : (
                        <button
                          onClick={() => markChapterDone(ch)}
                          className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          {t("முடித்ததாகக் குறி", "Mark Complete")}
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            ) : viewMode === "weekly" ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h2 className="font-bold text-[#0F2342] text-sm">
                  {t("தேதி வாரியான வாராந்திர இலக்குகள்", "Tasks Grouped by Date")}
                </h2>
                {tasks.length === 0 ? (
                  <p className="text-sm text-slate-500">{t("இலக்குகள் இல்லை.", "No tasks scheduled.")}</p>
                ) : (
                  Object.entries(
                    tasks.reduce<Record<string, StudyTask[]>>((acc, task) => {
                      (acc[task.plan_date] ||= []).push(task);
                      return acc;
                    }, {})
                  ).map(([dt, dayTasks]) => (
                    <div key={dt} className="border border-slate-200 rounded-xl p-3">
                      <p className="text-xs font-bold text-teal-800 mb-2">{dt}</p>
                      <ul className="space-y-1 text-sm">
                        {dayTasks.map((tk) => (
                          <li key={tk.id} className="flex justify-between">
                            <span className={tk.is_completed ? "line-through text-slate-400" : "text-slate-800"}>
                              {tk.title_ta}
                            </span>
                            <span className="text-xs text-slate-500">{tk.target_minutes}m</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
                {tasks.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">
                    {t("இலக்குகள் எதுவும் இல்லை. மேலே புதிய இலக்கைச் சேர்க்கவும்.", "No tasks yet. Add your first study target above.")}
                  </p>
                ) : (
                  tasks.map((task) => (
                    <div key={task.id} className="p-4 flex items-center justify-between gap-3">
                      <button
                        onClick={() => toggleTask(task)}
                        className="flex items-center gap-3 text-left cursor-pointer"
                      >
                        {task.is_completed ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                        ) : (
                          <Circle className="w-5 h-5 text-slate-400 shrink-0" />
                        )}
                        <div>
                          <p className={`text-sm font-semibold ${task.is_completed ? "line-through text-slate-400" : "text-[#0F2342]"}`}>
                            {task.title_ta}
                          </p>
                          <p className="text-xs text-slate-500">
                            {task.plan_date} · {task.target_minutes} {t("நிமிடம்", "mins")}
                          </p>
                        </div>
                      </button>
                      <button onClick={() => deleteTask(task.id)} className="text-rose-500 hover:text-rose-700 cursor-pointer">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
};
