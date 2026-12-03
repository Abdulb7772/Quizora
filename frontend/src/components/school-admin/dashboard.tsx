"use client";

import { useEffect, useState } from "react";

import { loadSchoolAdminDashboardData } from "@/app/(protected)/school-admin/dashboard/actions";
import { showError } from "@/lib/toast";

type SubjectScore = {
  name: string;
  score: number | null;
};

type CompletedSubjectScore = {
  name: string;
  score: number;
};

type DashboardData = Awaited<ReturnType<typeof loadSchoolAdminDashboardData>>;
type DashboardClass = DashboardData["classes"][number];

function averageScore(scores: SubjectScore[]) {
  const completedScores = scores.flatMap((item) =>
    item.score === null ? [] : [item.score],
  );
  return completedScores.length
    ? Math.round(completedScores.reduce((total, score) => total + score, 0) / completedScores.length)
    : 0;
}

function ScoreLine({ score, label }: { score: number; label: string }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
        <span className="truncate text-slate-300">{label}</span>
        <span className="font-semibold text-cyan-200">{score}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-gradient-to-r from-blue-500 via-cyan-400 to-emerald-300 transition-[width] duration-700"
          style={{ width: `${score}%` }}
        />
      </div>
    </div>
  );
}

function SubjectPie({ scores }: { scores: CompletedSubjectScore[] }) {
  const average = averageScore(scores);
  const total = scores.reduce((sum, score) => sum + (score.score ?? 0), 0) || 1;
  const colors = ["#67e8f9", "#818cf8", "#34d399", "#fbbf24", "#f472b6"];
  const segments = scores.reduce<{ start: number; values: string[] }>(
    (result, score, index) => {
      const end = result.start + ((score.score ?? 0) / total) * 360;
      return {
        start: end,
        values: [
          ...result.values,
          `${colors[index % colors.length]} ${result.start}deg ${end}deg`,
        ],
      };
    },
    { start: 0, values: [] },
  ).values;

  return (
    <div
      className="relative h-32 w-32 shrink-0 rounded-full p-3"
      style={{ background: `conic-gradient(${segments.join(", ")})` }}
    >
      <div className="flex h-full w-full flex-col items-center justify-center rounded-full bg-[#0b1830]">
        <span className="text-2xl font-bold text-white">{average}%</span>
        <span className="text-[10px] uppercase tracking-wider text-slate-500">Average</span>
      </div>
    </div>
  );
}

export function SchoolAdminDashboard() {
  const [classes, setClasses] = useState<DashboardClass[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    void loadSchoolAdminDashboardData().then((result) => {
      if (result.error) showError(result.error);
      else setClasses(result.classes);
      setLoaded(true);
    }).catch((error: unknown) => {
      console.error("School dashboard data could not be loaded:", error);
      showError("School dashboard data could not be loaded.");
      setLoaded(true);
    });
  }, []);

  if (!loaded) {
    return <div className="min-h-96" aria-hidden="true" />;
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">School Admin</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Class performance
          </h1>
          <p className="mt-2 text-slate-400">
            Review subject averages and the teachers responsible for each class.
          </p>
        </div>
        <div className="rounded-full border border-cyan-300/20 bg-cyan-300/10 px-4 py-2 text-sm font-medium text-cyan-100">
          {classes.length} {classes.length === 1 ? "class" : "classes"} tracked
        </div>
      </header>

      <section aria-label="Class performance" className="grid gap-5 lg:grid-cols-2">
        {classes.length ? classes.map((classGroup) => {
          const scores = classGroup.subjectScores;
          const completedScores = scores.filter(
            (score): score is SubjectScore & { score: number } =>
              score.score !== null,
          );
          const classTeachers = classGroup.teachers;

          return (
            <article
              className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 shadow-xl shadow-slate-950/10 backdrop-blur-md"
              key={classGroup.id}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">
                    Section {classGroup.section}
                  </p>
                  <h2 className="mt-2 text-xl font-semibold text-white">{classGroup.name}</h2>
                </div>
                <span className="rounded-full bg-white/10 px-3 py-1 text-xs text-slate-300">
                  {classGroup.studentCount} students · {classTeachers.length}{" "}
                  {classTeachers.length === 1 ? "teacher" : "teachers"}
                </span>
              </div>

              {completedScores.length ? (
                <div className="mt-6 flex items-center gap-6">
                  <SubjectPie scores={completedScores} />
                  <div className="min-w-0 flex-1 space-y-3">
                    {scores.map((score) => score.score === null ? (
                      <p className="text-sm text-slate-500" key={score.name}>
                        {score.name} · No completed scores
                      </p>
                    ) : (
                      <ScoreLine key={score.name} label={score.name} score={score.score} />
                    ))}
                  </div>
                </div>
              ) : (
                <p className="mt-6 rounded-xl border border-white/10 bg-slate-950/20 p-4 text-sm text-slate-400">
                  No completed assessment scores for this class yet.
                </p>
              )}

              <div className="mt-7 border-t border-white/10 pt-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">Class teachers</h3>
                </div>
                {classTeachers.length ? (
                  <div className="space-y-2">
                    {classTeachers.map((teacher) => (
                      <div className="rounded-lg border border-white/10 px-3 py-2" key={teacher.id}>
                        <p className="font-medium text-white">{teacher.name}</p>
                        <p className="mt-1 text-xs text-slate-400">
                          {teacher.subjects.join(", ") || "No subjects assigned"}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No teachers assigned to this class yet.</p>
                )}
              </div>
            </article>
          );
        }) : (
          <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.04] p-12 text-center lg:col-span-2">
            <h2 className="font-semibold text-white">No classes added yet</h2>
            <p className="mt-2 text-sm text-slate-400">
              Add a class and its subjects to start seeing performance here.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
