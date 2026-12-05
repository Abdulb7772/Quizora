"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import type { SchoolClass } from "@/lib/school-admin-data";
import {
  type TeacherAssessment,
} from "@/lib/teacher-data";
import {
  activateTeacherAssessment,
  endTeacherAssessment,
  loadTeacherLiveAttempts,
  loadTeacherAssignmentContext,
  loadTeacherAssessments,
  restartTeacherAssessmentAttempt,
  suspendTeacherAssessmentAttempt,
} from "./tests/db-actions";

type LiveAttempt = {
  id: string;
  studentId: string;
  name: string;
  rollNumber: string;
  startedAt: string;
  status: string;
  endReason: string | null;
  restartCount: number;
  canRestart: boolean;
  score: number | null;
  totalQuestions: number | null;
  percentage: number | null;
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
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [assessments, setAssessments] = useState<TeacherAssessment[]>([]);
  const [attemptsByAssessment, setAttemptsByAssessment] = useState<Record<string, LiveAttempt[]>>({});
  const [selectedClassId, setSelectedClassId] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [restartingAttemptId, setRestartingAttemptId] = useState("");
  const [suspendingAttemptId, setSuspendingAttemptId] = useState("");
  const [changingAssessmentId, setChangingAssessmentId] = useState("");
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
        const [contextResult, assessmentResult] = await Promise.all([
          loadTeacherAssignmentContext(),
          loadTeacherAssessments(),
        ]);
        if (cancelled) return;
        if (contextResult.error || assessmentResult.error) {
          setError(contextResult.error ?? assessmentResult.error ?? "Could not load teacher data.");
          return;
        }
        setClasses(contextResult.classes);
        setAssessments(assessmentResult.assessments);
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

  const activeAssessments = useMemo(() => {
    const activeAssessment = assessments.find(
      (assessment) =>
        assessment.active &&
        (selectedClassId === "all" || assessment.classId === selectedClassId),
    );
    return activeAssessment ? [activeAssessment] : [];
  },
    [assessments, selectedClassId],
  );
  const visibleAssessments = useMemo(
    () =>
      assessments.filter(
        (assessment) =>
          selectedClassId === "all" || assessment.classId === selectedClassId,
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
    if (!window.confirm("Restart this student's test from the beginning with a fresh shuffle and full time?")) {
      return;
    }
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

  const suspendAttempt = async (attemptId: string) => {
    if (!window.confirm("Suspend this student's active test? They will be able to restart it from the beginning.")) {
      return;
    }
    setSuspendingAttemptId(attemptId);
    try {
      const result = await suspendTeacherAssessmentAttempt({ attemptId });
      if (result.error) {
        setError(result.error);
        return;
      }
      setError("");
      await refreshLiveAttempts(activeAssessments);
    } catch (suspendError) {
      setError(
        suspendError instanceof Error
          ? `Could not suspend the assessment: ${suspendError.message}`
          : "Could not suspend the assessment.",
      );
    } finally {
      setSuspendingAttemptId("");
    }
  };

  const activateAssessment = async (assessment: TeacherAssessment) => {
    setChangingAssessmentId(assessment.id);
    try {
      const result = await activateTeacherAssessment({ assessmentId: assessment.id });
      if (result.error) {
        setError(result.error);
        return;
      }
      const loaded = await loadTeacherAssessments();
      if (loaded.error) {
        setError(loaded.error);
        return;
      }
      setAssessments(loaded.assessments);
      setError("");
    } catch (activateError) {
      setError(
        activateError instanceof Error
          ? `Could not activate ${assessment.title}: ${activateError.message}`
          : `Could not activate ${assessment.title}.`,
      );
    } finally {
      setChangingAssessmentId("");
    }
  };

  const closeAssessment = async (assessment: TeacherAssessment) => {
    if (!window.confirm(`End "${assessment.title}" for all students now?`)) return;
    setChangingAssessmentId(assessment.id);
    try {
      const result = await endTeacherAssessment({ assessmentId: assessment.id });
      if (result.error) {
        setError(result.error);
        return;
      }
      const loaded = await loadTeacherAssessments();
      if (loaded.error) {
        setError(loaded.error);
        return;
      }
      setAssessments(loaded.assessments);
      setError("");
    } catch (endError) {
      setError(
        endError instanceof Error
          ? `Could not end ${assessment.title}: ${endError.message}`
          : `Could not end ${assessment.title}.`,
      );
    } finally {
      setChangingAssessmentId("");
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
            Activate one of your tests to monitor students taking it.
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
            <h2 className="text-xl font-semibold text-white">
              {activeAssessments.length ? "Current assessment" : "Your tests and papers"}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              {activeAssessments.length
                ? "Students taking or completing this assessment are shown below."
                : "Choose one assessment to make it available to students."}
            </p>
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
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="rounded-full bg-emerald-300/10 px-3 py-1 text-xs font-semibold text-emerald-200">
                        {inProgressCount} in progress · {startedStudents.length} students
                      </span>
                      <button
                        className="rounded-lg border border-rose-300/30 px-3 py-2 text-sm font-semibold text-rose-200 hover:bg-rose-300/10 disabled:opacity-50"
                        disabled={changingAssessmentId === assessment.id}
                        onClick={() => void closeAssessment(assessment)}
                        type="button"
                      >
                        {changingAssessmentId === assessment.id ? "Ending..." : "End test"}
                      </button>
                    </div>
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
                              {attempt.rollNumber} · {attempt.restartCount}{" "}
                              {attempt.restartCount === 1 ? "restart" : "restarts"} ·{" "}
                              {attempt.status === "in_progress"
                                ? "In progress"
                                : attempt.status === "completed"
                                  ? "Completed"
                                  : attempt.status === "closed"
                                    ? "Ended by teacher"
                                    : `Ended${attempt.endReason ? `: ${attempt.endReason.replace(/-/g, " ")}` : ""}`}
                              {attempt.startedAt ? ` · Started ${new Date(attempt.startedAt).toLocaleString()}` : ""}
                            </p>
                            {attempt.score !== null && attempt.totalQuestions !== null ? (
                              <p className="mt-1 text-sm font-semibold text-cyan-200">
                                Score: {attempt.score} / {attempt.totalQuestions}
                                {attempt.percentage !== null ? ` (${attempt.percentage}%)` : ""}
                              </p>
                            ) : null}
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
                                      Place name unavailable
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
                          <div className="flex shrink-0 flex-wrap gap-2">
                            {attempt.status === "in_progress" ? (
                              <button
                                className="rounded-lg border border-amber-300/30 px-4 py-2 text-sm font-semibold text-amber-100 transition hover:bg-amber-300/10 disabled:cursor-wait disabled:opacity-60"
                                disabled={suspendingAttemptId === attempt.id}
                                onClick={() => void suspendAttempt(attempt.id)}
                                type="button"
                              >
                                {suspendingAttemptId === attempt.id ? "Suspending..." : "Suspend test"}
                              </button>
                            ) : null}
                            {attempt.canRestart ? (
                              <button
                                className="rounded-lg bg-cyan-300 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-200 disabled:cursor-wait disabled:opacity-60"
                                disabled={restartingAttemptId === attempt.id}
                                onClick={() => void restartAttempt(attempt.id)}
                                type="button"
                              >
                                {restartingAttemptId === attempt.id ? "Restarting..." : "Restart from beginning"}
                              </button>
                            ) : null}
                          </div>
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
        ) : visibleAssessments.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {visibleAssessments.map((assessment) => {
              const classGroup = classes.find((item) => item.id === assessment.classId);
              return (
                <article
                  className="rounded-2xl border border-white/10 bg-white/[0.05] p-5"
                  key={assessment.id}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                        {assessment.kind}
                      </p>
                      <h3 className="mt-2 text-lg font-semibold text-white">{assessment.title}</h3>
                      <p className="mt-1 text-sm text-slate-400">
                        {classGroup ? `${classGroup.name} — Section ${classGroup.section} · ` : ""}
                        {assessment.subject}
                      </p>
                      <p className="mt-3 text-xs text-slate-500">
                        {assessment.attemptCount ?? 0} student attempts recorded
                      </p>
                    </div>
                    <Link
                      className="shrink-0 rounded-lg border border-white/10 px-3 py-2 text-sm font-semibold text-cyan-100 hover:border-cyan-300/40"
                      href={`/teacher/scores?assessmentId=${encodeURIComponent(assessment.id)}`}
                    >
                      Scores
                    </Link>
                  </div>
                  <button
                    className="mt-5 w-full rounded-xl bg-cyan-300 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-200 disabled:cursor-wait disabled:opacity-50"
                    disabled={changingAssessmentId === assessment.id}
                    onClick={() => void activateAssessment(assessment)}
                    type="button"
                  >
                    {changingAssessmentId === assessment.id ? "Activating..." : "Activate test"}
                  </button>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-white/15 p-10 text-center text-sm text-slate-400">
            No tests or papers have been created yet. Add one from Add Tests/Papers.
          </p>
        )}
      </section>
    </div>
  );
}
