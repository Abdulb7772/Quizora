"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  defaultClasses,
  readStoredData,
  classesStorageKey,
  type SchoolClass,
} from "@/lib/school-admin-data";
import {
  teacherAssessmentsStorageKey,
  type TeacherAssessment,
} from "@/lib/teacher-data";
import {
  loadTeacherLiveAttempts,
  loadTeacherAssessments,
  restartTeacherAssessmentAttempt,
  saveTeacherAssessment,
} from "./tests/db-actions";

type LiveAttempt = {
  id: string;
  studentId: string;
  name: string;
  rollNumber: string;
  startedAt: string;
  status: string;
  endReason: string | null;
  remainingSeconds: number | null;
  location: {
    latitude: number;
    longitude: number;
    label: string | null;
    accuracy: number | null;
    capturedAt: string;
  } | null;
};

function formatCoordinate(value: number, positive: string, negative: string) {
  return `${Math.abs(value).toFixed(5)}° ${value >= 0 ? positive : negative}`;
}

export default function TeacherDashboardPage() {
  const [classes, setClasses] = useState<SchoolClass[]>(defaultClasses);
  const [assessments, setAssessments] = useState<TeacherAssessment[]>([]);
  const [attemptsByAssessment, setAttemptsByAssessment] = useState<Record<string, LiveAttempt[]>>({});
  const [selectedClassId, setSelectedClassId] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [restartingAttemptId, setRestartingAttemptId] = useState("");
  const [copiedLocationId, setCopiedLocationId] = useState("");

  const refreshLiveAttempts = useCallback(async (activeAssessments: TeacherAssessment[]) => {
    try {
      const results = await Promise.all(
        activeAssessments.map(async (assessment) => ({
          assessmentId: assessment.id,
          result: await loadTeacherLiveAttempts({ assessmentId: assessment.id }),
        })),
      );
      const nextAttempts: Record<string, LiveAttempt[]> = {};
      for (const { assessmentId, result } of results) {
        if (result.error) {
          setError(result.error);
          continue;
        }
        nextAttempts[assessmentId] = result.attempts;
      }
      setAttemptsByAssessment(nextAttempts);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? `Could not load students who started assessments: ${loadError.message}`
          : "Could not load students who started assessments.",
      );
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadAssessments = async () => {
      try {
        setClasses(readStoredData(classesStorageKey, defaultClasses));
        const localAssessments = readStoredData<TeacherAssessment[]>(
          teacherAssessmentsStorageKey,
          [],
        );
        let result = await loadTeacherAssessments();
        if (cancelled) return;
        if (result.error) {
          setError(result.error);
          setAssessments(localAssessments);
          return;
        }

        const persistedIds = new Set(result.assessments.map((assessment) => assessment.id));
        const localOnlyAssessments = localAssessments.filter(
          (assessment) => !persistedIds.has(assessment.id),
        );
        for (const assessment of localOnlyAssessments) {
          const saveResult = await saveTeacherAssessment({
            ...assessment,
            durationMinutes: assessment.durationMinutes ?? 45,
            createdAt: assessment.createdAt || new Date().toISOString(),
          });
          if (saveResult.error) {
            setError(`Could not sync ${assessment.title}: ${saveResult.error}`);
            break;
          }
        }
        if (localOnlyAssessments.length) {
          result = await loadTeacherAssessments();
          if (result.error) {
            setError(result.error);
            setAssessments(localAssessments);
            return;
          }
        }

        const nextAssessments = result.assessments.length
          ? result.assessments
          : localAssessments;
        setAssessments(nextAssessments);
        if (result.assessments.length) {
          window.localStorage.setItem(
            teacherAssessmentsStorageKey,
            JSON.stringify(result.assessments),
          );
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? `Could not load assessments: ${loadError.message}`
              : "Could not load assessments.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void loadAssessments();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeAssessments = useMemo(
    () =>
      assessments.filter(
        (assessment) =>
          assessment.active &&
          (selectedClassId === "all" || assessment.classId === selectedClassId),
      ),
    [assessments, selectedClassId],
  );

  useEffect(() => {
    if (loading) return;
    const initialRefresh = window.setTimeout(
      () => void refreshLiveAttempts(activeAssessments),
      0,
    );
    const interval = window.setInterval(
      () => void refreshLiveAttempts(activeAssessments),
      5000,
    );
    return () => {
      window.clearTimeout(initialRefresh);
      window.clearInterval(interval);
    };
  }, [activeAssessments, loading, refreshLiveAttempts]);

  const totalStarted = activeAssessments.reduce(
    (total, assessment) =>
      total + (attemptsByAssessment[assessment.id]?.filter((attempt) => attempt.status === "in_progress").length ?? 0),
    0,
  );

  const restartAttempt = async (attemptId: string) => {
    setRestartingAttemptId(attemptId);
    try {
      const result = await restartTeacherAssessmentAttempt({ attemptId });
      if (result.error) {
        setError(result.error);
        return;
      }
      setError("");
      await refreshLiveAttempts(activeAssessments);
    } catch (restartError) {
      setError(
        restartError instanceof Error
          ? `Could not restart the assessment: ${restartError.message}`
          : "Could not restart the assessment.",
      );
    } finally {
      setRestartingAttemptId("");
    }
  };

  const copyLocation = async (attempt: LiveAttempt) => {
    if (!attempt.location) return;
    const coordinates = [
      `${formatCoordinate(attempt.location.latitude, "N", "S")} latitude`,
      `${formatCoordinate(attempt.location.longitude, "E", "W")} longitude`,
    ].join(", ");
    const copiedValue = attempt.location.label
      ? `${attempt.location.label} (${coordinates})`
      : coordinates;
    try {
      await navigator.clipboard.writeText(copiedValue);
      setCopiedLocationId(attempt.id);
    } catch (copyError) {
      setError(
        copyError instanceof Error
          ? `Could not copy location: ${copyError.message}`
          : "Could not copy location.",
      );
    }
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">Teacher</p>
          <h1 className="mt-2 text-3xl font-semibold text-white">Teaching dashboard</h1>
          <p className="mt-2 text-slate-400">
            Students appear here after they start an active test or paper.
          </p>
        </div>
        <label className="text-sm font-medium text-slate-300">
          Class
          <select
            className="ml-3 rounded-xl border border-white/10 bg-slate-950/60 px-4 py-3 text-sm text-white outline-none focus:border-cyan-300/60"
            onChange={(event) => setSelectedClassId(event.target.value)}
            value={selectedClassId}
          >
            <option value="all">All classes</option>
            {classes.map((classGroup) => (
              <option key={classGroup.id} value={classGroup.id}>
                {classGroup.name} — Section {classGroup.section}
              </option>
            ))}
          </select>
        </label>
      </header>

      {error ? (
        <p className="text-sm font-semibold text-red-400" role="alert">{error}</p>
      ) : null}

      <section className="grid gap-5 sm:grid-cols-2">
        <article className="rounded-2xl border border-white/10 bg-white/[0.05] p-5">
          <p className="text-sm text-slate-400">Active tests and papers</p>
          <p className="mt-3 text-3xl font-semibold text-white">{activeAssessments.length}</p>
        </article>
        <article className="rounded-2xl border border-white/10 bg-white/[0.05] p-5">
          <p className="text-sm text-slate-400">Students currently taking them</p>
          <p className="mt-3 text-3xl font-semibold text-white">{totalStarted}</p>
        </article>
      </section>

      <section>
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-white">Live assessments</h2>
            <p className="mt-1 text-sm text-slate-400">In-progress and ended attempts remain visible here.</p>
          </div>
          <span className="text-xs text-slate-500">Updates every 5 seconds</span>
        </div>

        {loading ? (
          <p className="rounded-2xl border border-white/10 bg-white/[0.05] p-8 text-center text-sm text-slate-400">
            Loading assessments...
          </p>
        ) : activeAssessments.length ? (
          <div className="space-y-5">
            {activeAssessments.map((assessment) => {
              const startedStudents = attemptsByAssessment[assessment.id] ?? [];
              const inProgressCount = startedStudents.filter((attempt) => attempt.status === "in_progress").length;
              const classGroup = classes.find((item) => item.id === assessment.classId);
              return (
                <article
                  className="rounded-2xl border border-white/10 bg-white/[0.05] p-5"
                  key={assessment.id}
                >
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                        Active {assessment.kind}
                      </p>
                      <h3 className="mt-1 text-lg font-semibold text-white">{assessment.title}</h3>
                      <p className="mt-1 text-sm text-slate-400">
                        {classGroup ? `${classGroup.name} — Section ${classGroup.section} · ` : ""}
                        {assessment.subject}
                      </p>
                    </div>
                    <span className="rounded-full bg-emerald-300/10 px-3 py-1 text-xs font-semibold text-emerald-200">
                      {inProgressCount} in progress · {startedStudents.length} attempts
                    </span>
                  </div>

                  {startedStudents.length ? (
                    <ul className="mt-4 divide-y divide-white/10 rounded-xl border border-white/10">
                      {startedStudents.map((attempt) => (
                        <li
                          className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                          key={attempt.id}
                        >
                          <div>
                            <p className="font-medium text-white">{attempt.name}</p>
                            <p className="mt-1 text-sm text-slate-400">
                              {attempt.rollNumber} · {attempt.status === "in_progress" ? "In progress" : `Ended${attempt.endReason ? `: ${attempt.endReason.replace(/-/g, " ")}` : ""}`}
                              {attempt.startedAt ? ` · Started ${new Date(attempt.startedAt).toLocaleTimeString()}` : ""}
                            </p>
                            {attempt.remainingSeconds !== null ? (
                              <p className="mt-1 text-xs text-cyan-200">
                                Time remaining: {Math.floor(attempt.remainingSeconds / 60)}m {attempt.remainingSeconds % 60}s
                              </p>
                            ) : null}
                            {attempt.location ? (
                              <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-cyan-200/10 bg-slate-950/35 p-3">
                                <span aria-hidden="true" className="text-lg text-cyan-200">⌖</span>
                                <div className="text-xs">
                                  <p className="font-semibold text-slate-200">Login location</p>
                                  {attempt.location.label ? (
                                    <p className="mt-1 text-sm font-semibold text-cyan-100">
                                      {attempt.location.label}
                                    </p>
                                  ) : (
                                    <p className="mt-1 text-amber-200">
                                      Location name not yet saved in MongoDB
                                    </p>
                                  )}
                                  <p className="mt-1 text-slate-500">
                                    {formatCoordinate(attempt.location.latitude, "North", "South")} ·{" "}
                                    {formatCoordinate(attempt.location.longitude, "East", "West")}
                                  </p>
                                  {attempt.location.accuracy !== null ? (
                                    <p className="mt-1 text-slate-500">
                                      Accurate to about {Math.round(attempt.location.accuracy)} meters
                                    </p>
                                  ) : null}
                                </div>
                                <button
                                  className="ml-auto rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-cyan-100 transition hover:border-cyan-200/30 hover:bg-cyan-200/10"
                                  onClick={() => void copyLocation(attempt)}
                                  type="button"
                                >
                                  {copiedLocationId === attempt.id ? "Copied" : "Copy location"}
                                </button>
                              </div>
                            ) : (
                              <p className="mt-2 text-xs text-slate-500">
                                Location unavailable (permission denied or unavailable).
                              </p>
                            )}
                          </div>
                          {attempt.status === "interrupted" && (attempt.remainingSeconds ?? 0) > 0 ? (
                            <button
                              className="shrink-0 rounded-lg bg-cyan-300 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-200 disabled:cursor-wait disabled:opacity-60"
                              disabled={restartingAttemptId === attempt.id}
                              onClick={() => void restartAttempt(attempt.id)}
                              type="button"
                            >
                              {restartingAttemptId === attempt.id ? "Restarting..." : "Restart with time left"}
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-4 rounded-xl border border-dashed border-white/10 p-4 text-sm text-slate-400">
                      No students have started this assessment yet.
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-white/15 p-10 text-center text-sm text-slate-400">
            No active tests or papers. Activate an assessment from Add Tests/Papers first.
          </p>
        )}
      </section>
    </div>
  );
}
