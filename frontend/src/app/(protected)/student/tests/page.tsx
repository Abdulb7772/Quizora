"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";

import {
  readStoredData,
  studentsStorageKey,
  type SchoolStudent,
} from "@/lib/school-admin-data";
import {
  studentAttemptsStorageKey,
  teacherAssessmentsStorageKey,
  teacherMcqsStorageKey,
  type StudentAttempt,
  type TeacherAssessment,
  type TeacherMcq,
} from "@/lib/teacher-data";
import {
  finishStudentAssessment,
  loadStudentAttemptStatus,
  loadStudentAssessmentData,
  saveStudentAssessmentProgress,
  startStudentAssessment,
} from "../actions";

type Mode = "practice" | "exam" | "taken";
type StudentLocation = {
  latitude: number;
  longitude: number;
  accuracy?: number;
  capturedAt: string;
};

function requestStudentLocation(): Promise<StudentLocation | null> {
  if (!navigator.geolocation) return Promise.resolve(null);

  return new Promise((resolve) => {
    try {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => resolve({
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
          capturedAt: new Date().toISOString(),
        }),
        () => resolve(null),
        { enableHighAccuracy: false, maximumAge: 30_000, timeout: 8_000 },
      );
    } catch {
      resolve(null);
    }
  });
}

export default function StudentTestsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const modeParam = searchParams.get("mode");
  const mode: Mode = modeParam === "exam" || modeParam === "taken" ? modeParam : "practice";
  const requestedAssessmentId = searchParams.get("assessmentId");
  const autoStartRequested = searchParams.get("autoStart") === "1";
  const { data: session } = useSession();
  const [student, setStudent] = useState<Pick<SchoolStudent, "name" | "rollNumber" | "classId"> | null>(null);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [progressError, setProgressError] = useState("");
  const [assessments, setAssessments] = useState<TeacherAssessment[]>([]);
  const [mcqs, setMcqs] = useState<TeacherMcq[]>([]);
  const [attempts, setAttempts] = useState<StudentAttempt[]>([]);
  const [activeAssessment, setActiveAssessment] = useState<TeacherAssessment | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [questionOrder, setQuestionOrder] = useState<string[]>([]);
  const [optionOrders, setOptionOrders] = useState<Record<string, number[]>>({});
  const [questionIndex, setQuestionIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [mouseWarningSeconds, setMouseWarningSeconds] = useState<number | null>(null);
  const [started, setStarted] = useState(false);
  const [starting, setStarting] = useState(false);
  const mouseWarningRef = useRef(false);
  const attemptEndingRef = useRef(false);
  const autoStartHandledRef = useRef(false);
  const answersRef = useRef(answers);
  const questionIndexRef = useRef(questionIndex);
  const remainingSecondsRef = useRef(remainingSeconds);
  const attemptIdRef = useRef(attemptId);

  useEffect(() => {
    answersRef.current = answers;
    questionIndexRef.current = questionIndex;
    remainingSecondsRef.current = remainingSeconds;
    attemptIdRef.current = attemptId;
  }, [answers, attemptId, questionIndex, remainingSeconds]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const students = readStoredData<SchoolStudent[]>(studentsStorageKey, []);
      const currentStudent =
        students.find(
          (item) =>
            item.rollNumber.toUpperCase() === session?.user.rollNumber?.toUpperCase(),
        ) ??
        students.find(
          (item) =>
            item.rollNumber.toUpperCase() === session?.user.name?.toUpperCase(),
        ) ??
        null;
      const localAssessments = readStoredData<TeacherAssessment[]>(teacherAssessmentsStorageKey, []);
      const localMcqs = readStoredData<TeacherMcq[]>(teacherMcqsStorageKey, []);
      const localAttempts = readStoredData<StudentAttempt[]>(studentAttemptsStorageKey, []);
      const result = await loadStudentAssessmentData();
      if (cancelled) return;
      if (result.error) {
        setLoadError(result.error);
        setStudent(null);
        setAssessments([]);
        setMcqs([]);
        setAttempts([]);
        setDataLoaded(true);
        return;
      }

      setLoadError("");
      if (result.source === "local") {
        setAttempts(localAttempts);
        setStudent(currentStudent);
        setAssessments(localAssessments);
        setMcqs(localMcqs);
      } else {
        setAttempts(result.attempts);
        setStudent(result.student);
        setAssessments(result.assessments);
        setMcqs(result.mcqs);
      }
      setDataLoaded(true);
    };
    void load().catch((error: unknown) => {
      if (!cancelled) {
        setLoadError(error instanceof Error ? error.message : "Could not load student assessments.");
        setDataLoaded(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [session?.user.rollNumber, session?.user.email, session?.user.name]);

  const submitAttempt = useCallback(async (
    assessment: TeacherAssessment,
    finalAnswers: Record<string, number>,
    reason: StudentAttempt["reason"],
    timeLeft = remainingSecondsRef.current,
  ) => {
    if (attemptEndingRef.current) return;
    attemptEndingRef.current = true;
    try {
      const finishResult = await finishStudentAssessment({
        assessmentId: assessment.id,
        attemptId: attemptIdRef.current,
        reason,
        remainingSeconds: timeLeft,
        answers: finalAnswers,
        questionIndex: questionIndexRef.current,
      });
      if (finishResult.error) {
        attemptEndingRef.current = false;
        setLoadError(finishResult.error);
        return;
      }
    } catch (error) {
      attemptEndingRef.current = false;
      setLoadError(error instanceof Error ? error.message : "Could not submit the assessment.");
      return;
    }

    const assessmentMcqs = mcqs.filter((mcq) => mcq.assessmentId === assessment.id);
    const correct = assessmentMcqs.reduce(
      (total, mcq) => total + (finalAnswers[mcq.id] === mcq.correctOption ? 1 : 0),
      0,
    );
    const percentage = assessmentMcqs.length
      ? Math.round((correct / assessmentMcqs.length) * 100)
      : 0;
    const attempt: StudentAttempt = {
      id: `attempt-${crypto.randomUUID()}`,
      assessmentId: assessment.id,
      studentRollNumber: student?.rollNumber ?? "DEMO-001",
      answers: finalAnswers,
      score: correct,
      percentage,
      submittedAt: new Date().toISOString(),
      reason,
      attemptNumber:
        readStoredData<StudentAttempt[]>(studentAttemptsStorageKey, []).filter(
          (item) =>
            item.assessmentId === assessment.id &&
            item.studentRollNumber === (student?.rollNumber ?? "DEMO-001"),
        ).length + 1,
      attemptCount:
        readStoredData<StudentAttempt[]>(studentAttemptsStorageKey, []).filter(
          (item) =>
            item.assessmentId === assessment.id &&
            item.studentRollNumber === (student?.rollNumber ?? "DEMO-001"),
        ).length + 1,
      status:
        reason === "completed"
          ? "completed"
          : timeLeft > 0
            ? "interrupted"
            : "expired",
      totalQuestions: assessmentMcqs.length,
      assessmentTitle: assessment.title,
    };
    const nextAttempts = [
      ...readStoredData<StudentAttempt[]>(studentAttemptsStorageKey, []),
      attempt,
    ];
    window.localStorage.setItem(studentAttemptsStorageKey, JSON.stringify(nextAttempts));
    try {
      const history = await loadStudentAssessmentData();
      setAttempts(
        !history.error && history.source === "database"
          ? history.attempts
          : nextAttempts,
      );
    } catch (error) {
      setAttempts(nextAttempts);
      setLoadError(
        error instanceof Error
          ? `Attempt saved, but history could not be refreshed: ${error.message}`
          : "Attempt saved, but history could not be refreshed.",
      );
    }
    setActiveAssessment(null);
    setStarted(false);
    remainingSecondsRef.current = 0;
    attemptIdRef.current = null;
    setAttemptId(null);
    setAnswers({});
    setQuestionIndex(0);
    setQuestionOrder([]);
    setOptionOrders({});
    router.replace("/student/tests?mode=taken");
  }, [mcqs, router, student]);

  useEffect(() => {
    if (!started || !activeAssessment || remainingSecondsRef.current <= 0) return;
    const timer = window.setInterval(() => {
      const seconds = remainingSecondsRef.current;
      if (seconds <= 1) {
        remainingSecondsRef.current = 0;
        setRemainingSeconds(0);
        window.clearInterval(timer);
        void submitAttempt(activeAssessment, answersRef.current, "time-ended", 0);
        return;
      }

      const nextSeconds = seconds - 1;
      remainingSecondsRef.current = nextSeconds;
      setRemainingSeconds(nextSeconds);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [started, activeAssessment, submitAttempt]);

  useEffect(() => {
    if (!started || !activeAssessment) return;
    const timeout = window.setTimeout(() => {
      void saveStudentAssessmentProgress({
        assessmentId: activeAssessment.id,
        attemptId: attemptIdRef.current,
        answers,
        questionIndex,
      }).then((result) => {
        setProgressError(result.error ?? "");
      }).catch((error: unknown) => {
        setProgressError(
          error instanceof Error
            ? `Could not save your test progress: ${error.message}`
            : "Could not save your test progress.",
        );
      });
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [activeAssessment, answers, questionIndex, started]);

  useEffect(() => {
    if (!started || mode !== "exam" || !activeAssessment) return;
    let cancelled = false;
    let checking = false;
    const checkAssessmentStatus = async () => {
      if (checking) return;
      checking = true;
      try {
        const status = await loadStudentAttemptStatus({
          assessmentId: activeAssessment.id,
        });
        if (cancelled || status.error || !status.status) return;
        if (
          status.status === "in_progress" &&
          status.attemptId &&
          status.attemptId !== attemptIdRef.current
        ) {
          attemptEndingRef.current = true;
          setActiveAssessment(null);
          setStarted(false);
          router.replace(
            `/student/tests?mode=exam&assessmentId=${encodeURIComponent(activeAssessment.id)}&autoStart=1`,
          );
          return;
        }
        if (status.status === "in_progress") return;
        const history = await loadStudentAssessmentData();
        if (cancelled) return;
        if (history.error) {
          setLoadError(history.error);
        } else if (history.source === "database") {
          setAttempts(history.attempts);
        }
        attemptEndingRef.current = true;
        mouseWarningRef.current = false;
        setActiveAssessment(null);
        setStarted(false);
        router.replace("/student/tests?mode=taken");
      } catch (error) {
        if (!cancelled) {
          setProgressError(
            error instanceof Error
              ? `Could not check whether the assessment is still active: ${error.message}`
              : "Could not check whether the assessment is still active.",
          );
        }
      } finally {
        checking = false;
      }
    };
    const interval = window.setInterval(() => void checkAssessmentStatus(), 5000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [activeAssessment, mode, router, started]);

  useEffect(() => {
    if (!started || mode !== "exam") return;
    const handleKeyDown = () => {
      if (activeAssessment) {
        void submitAttempt(
          activeAssessment,
          answersRef.current,
          "keyboard",
          remainingSecondsRef.current,
        );
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [started, mode, activeAssessment, submitAttempt]);

  useEffect(() => {
    if (!started || mode !== "exam") return;

    let countdown: number | null = null;
    const enterWarning = () => {
      if (mouseWarningRef.current) return;
      mouseWarningRef.current = true;
      let secondsLeft = 10;
      setMouseWarningSeconds(secondsLeft);
      countdown = window.setInterval(() => {
        secondsLeft -= 1;
        setMouseWarningSeconds(secondsLeft);
        if (secondsLeft <= 0) {
          if (countdown !== null) window.clearInterval(countdown);
          if (activeAssessment) {
            void submitAttempt(
              activeAssessment,
              answersRef.current,
              "mouse-left",
              remainingSecondsRef.current,
            );
          }
        }
      }, 1000);
    };
    const leaveWarning = () => enterWarning();
    const returnToScreen = () => {
      if (!mouseWarningRef.current) return;
      mouseWarningRef.current = false;
      if (countdown !== null) window.clearInterval(countdown);
      setMouseWarningSeconds(null);
    };

    document.documentElement.addEventListener("mouseleave", leaveWarning);
    document.documentElement.addEventListener("mouseenter", returnToScreen);
    window.addEventListener("blur", leaveWarning);
    window.addEventListener("focus", returnToScreen);
    return () => {
      document.documentElement.removeEventListener("mouseleave", leaveWarning);
      document.documentElement.removeEventListener("mouseenter", returnToScreen);
      window.removeEventListener("blur", leaveWarning);
      window.removeEventListener("focus", returnToScreen);
      if (countdown !== null) window.clearInterval(countdown);
    };
  }, [started, mode, activeAssessment, submitAttempt]);

  const visibleAssessments = assessments.filter(
    (assessment) =>
      assessment.active &&
      (!student || assessment.classId === student.classId) &&
      (mode !== "practice" || assessment.kind === "test"),
  );
  const requestedAssessment = visibleAssessments.find(
    (assessment) => assessment.id === requestedAssessmentId,
  );
  const requestedMcqs = requestedAssessment
    ? mcqs.filter((mcq) => mcq.assessmentId === requestedAssessment.id)
    : [];
  const takenAttempts = attempts.filter(
    (attempt) => attempt.studentRollNumber === (student?.rollNumber ?? ""),
  );
  const assessmentMcqs = activeAssessment
    ? mcqs.filter((mcq) => mcq.assessmentId === activeAssessment.id)
    : [];
  const currentMcqs = questionOrder.length
    ? questionOrder.flatMap((id) => {
        const question = assessmentMcqs.find((item) => item.id === id);
        return question ? [question] : [];
      })
    : assessmentMcqs;
  const currentMcq = currentMcqs[questionIndex];

  const startAssessment = useCallback(async (
    assessment: TeacherAssessment,
    captureLocation = true,
  ) => {
    setStarting(true);
    setLoadError("");
    try {
      const location = captureLocation ? await requestStudentLocation() : null;
      const result = await startStudentAssessment({ assessmentId: assessment.id, location });
      if (result.error) {
        setLoadError(result.error);
        return;
      }
      attemptEndingRef.current = false;
      mouseWarningRef.current = false;
      const nextQuestionOrder = result.questionOrder ?? [];
      const nextOptionOrders = result.optionOrders ?? {};
      const questionCount = nextQuestionOrder.length || mcqs.filter(
        (item) => item.assessmentId === assessment.id,
      ).length;
      const nextQuestionIndex = Math.min(
        result.questionIndex ?? 0,
        Math.max(questionCount - 1, 0),
      );
      answersRef.current = result.answers ?? {};
      questionIndexRef.current = nextQuestionIndex;
      remainingSecondsRef.current = result.remainingSeconds ?? (assessment.durationMinutes ?? 45) * 60;
      attemptIdRef.current = result.attemptId ?? null;
      setAttemptId(result.attemptId ?? null);
      setQuestionOrder(nextQuestionOrder);
      setOptionOrders(nextOptionOrders);
      setActiveAssessment(assessment);
      setAnswers(result.answers ?? {});
      setQuestionIndex(nextQuestionIndex);
      setRemainingSeconds(result.remainingSeconds ?? (assessment.durationMinutes ?? 45) * 60);
      setStarted(true);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not start the assessment.");
    } finally {
      setStarting(false);
    }
  }, [mcqs]);

  useEffect(() => {
    if (!autoStartRequested) {
      autoStartHandledRef.current = false;
      return;
    }
    if (
      autoStartHandledRef.current ||
      mode !== "exam" ||
      !dataLoaded ||
      !requestedAssessment ||
      starting
    ) {
      return;
    }
    autoStartHandledRef.current = true;
    void startAssessment(requestedAssessment, false);
  }, [autoStartRequested, dataLoaded, mode, requestedAssessment, startAssessment, starting]);

  if (!dataLoaded) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-white/10 bg-white/[0.05] p-10 text-center text-sm text-slate-400">
        Loading assessments...
      </div>
    );
  }

  if (loadError) {
    return <p className="text-sm font-semibold text-red-400" role="alert">{loadError}</p>;
  }

  if (activeAssessment && started) {
    return (
      <div className="mx-auto max-w-3xl">
        {progressError ? (
          <p className="mb-4 rounded-xl border border-amber-300/20 bg-amber-300/10 px-4 py-3 text-sm text-amber-100" role="status">
            {progressError}
          </p>
        ) : null}
        <div className="fixed right-6 top-24 z-40 rounded-xl border border-cyan-300/30 bg-slate-950/95 px-4 py-3 shadow-2xl">
          <p className="text-xs uppercase tracking-wider text-slate-400">Time left</p>
          <p className="mt-1 font-mono text-2xl font-bold text-cyan-200">
            {Math.floor(remainingSeconds / 60).toString().padStart(2, "0")}:{(remainingSeconds % 60).toString().padStart(2, "0")}
          </p>
        </div>
        {mouseWarningSeconds !== null ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4" role="alert">
            <div className="w-full max-w-md rounded-2xl border border-rose-300/40 bg-[#190e20] p-6 text-center shadow-2xl">
              <p className="text-lg font-bold text-rose-200">Mouse not in screen</p>
              <p className="mt-2 text-sm text-slate-300">Return to the exam window within {mouseWarningSeconds} seconds or the test will be submitted automatically.</p>
            </div>
          </div>
        ) : null}
        {currentMcq ? (
          <article className="rounded-2xl border border-white/10 bg-white/[0.05] p-6 shadow-xl">
            <div className="flex items-center justify-between gap-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">{activeAssessment.title}</p>
              <p className="text-sm text-slate-400">{questionIndex + 1} / {currentMcqs.length}</p>
            </div>
            <nav aria-label="Question status" className="mt-5 flex flex-wrap gap-2">
              {currentMcqs.map((question, index) => {
                const isAnswered = Object.prototype.hasOwnProperty.call(answers, question.id);
                const isSkipped = index < questionIndex && !isAnswered;
                const isCurrent = index === questionIndex;
                return (
                  <button
                    aria-label={`Question ${index + 1}: ${isAnswered ? "answered" : isSkipped ? "skipped" : isCurrent ? "current" : "not visited"}`}
                    className={`h-9 min-w-9 rounded-lg border px-2 text-sm font-semibold transition ${
                      isAnswered
                        ? "border-emerald-300/50 bg-emerald-300/20 text-emerald-100"
                        : isSkipped
                          ? "border-amber-300/50 bg-amber-300/15 text-amber-100"
                          : isCurrent
                            ? "border-cyan-200 bg-cyan-300/20 text-white ring-2 ring-cyan-300/25"
                            : "border-white/10 bg-slate-950/40 text-slate-400 hover:border-white/30"
                    }`}
                    key={question.id}
                    onClick={() => {
                      questionIndexRef.current = index;
                      setQuestionIndex(index);
                    }}
                    type="button"
                  >
                    {index + 1}
                  </button>
                );
              })}
            </nav>
            <h1 className="mt-5 text-xl font-semibold text-white">{currentMcq.question}</h1>
            <div className="mt-6 space-y-3">
              {(optionOrders[currentMcq.id] ?? currentMcq.options.map((_, index) => index)).map(
                (optionIndex, displayIndex) => {
                  const option = currentMcq.options[optionIndex];
                  if (typeof option !== "string") return null;
                  return (
                <button
                  className={`w-full rounded-xl border px-4 py-3 text-left text-sm transition ${answers[currentMcq.id] === optionIndex ? "border-cyan-300 bg-cyan-300/15 text-white" : "border-white/10 bg-slate-950/30 text-slate-300 hover:border-cyan-300/40"}`}
                  key={`${currentMcq.id}-${optionIndex}`}
                  onClick={() => {
                    const nextAnswers = { ...answersRef.current, [currentMcq.id]: optionIndex };
                    answersRef.current = nextAnswers;
                    setAnswers(nextAnswers);
                  }}
                  type="button"
                >
                  <span className="mr-3 font-bold text-cyan-300">{String.fromCharCode(65 + displayIndex)}</span>{option}
                </button>
                  );
                },
              )}
            </div>
            <div className="mt-6 flex justify-between gap-3">
              <button
                className="rounded-xl border border-white/10 px-4 py-3 text-sm font-semibold text-slate-300 disabled:opacity-40"
                disabled={questionIndex === 0}
                onClick={() => {
                  const previousIndex = Math.max(0, questionIndexRef.current - 1);
                  questionIndexRef.current = previousIndex;
                  setQuestionIndex(previousIndex);
                }}
                type="button"
              >
                Previous
              </button>
              {questionIndex < currentMcqs.length - 1 ? (
                <button
                  className="rounded-xl bg-cyan-300 px-4 py-3 text-sm font-semibold text-slate-950"
                  onClick={() => {
                    const nextIndex = Math.min(questionIndexRef.current + 1, currentMcqs.length - 1);
                    questionIndexRef.current = nextIndex;
                    setQuestionIndex(nextIndex);
                  }}
                  type="button"
                >
                  Next
                </button>
              ) : (
                <button className="rounded-xl bg-emerald-300 px-4 py-3 text-sm font-semibold text-slate-950" onClick={() => submitAttempt(activeAssessment, answers, "completed")} type="button">Submit test</button>
              )}
            </div>
          </article>
        ) : (
          <div className="rounded-2xl border border-dashed border-white/15 p-10 text-center"><p className="text-white">This assessment has no MCQs.</p></div>
        )}
      </div>
    );
  }

  if (mode === "taken") {
    return (
      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-indigo-300">History</p>
        <h1 className="mt-2 text-3xl font-semibold text-white">Already taken tests</h1>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {takenAttempts.map((attempt) => {
            const assessment = assessments.find((item) => item.id === attempt.assessmentId);
            return (
              <article className="rounded-2xl border border-white/10 bg-white/[0.05] p-5" key={attempt.id}>
                <p className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                  Attempt {attempt.attemptNumber ?? 1} of {attempt.attemptCount ?? attempt.attemptNumber ?? 1} ·{" "}
                  {(attempt.status ?? attempt.reason).replace(/-/g, " ")}
                </p>
                <h2 className="mt-2 text-lg font-semibold text-white">
                  {attempt.assessmentTitle ?? assessment?.title ?? "Test"}
                </h2>
                <p className="mt-3 text-3xl font-bold text-cyan-200">{attempt.percentage}%</p>
                <p className="mt-1 text-sm text-slate-400">
                  {attempt.score} / {attempt.totalQuestions ?? "—"} correct ·{" "}
                  {attempt.submittedAt ? new Date(attempt.submittedAt).toLocaleString() : "Date unavailable"}
                </p>
              </article>
            );
          })}
          {!takenAttempts.length ? <div className="rounded-2xl border border-dashed border-white/15 p-12 text-center md:col-span-2"><p className="font-semibold text-white">No taken tests</p><p className="mt-2 text-sm text-slate-400">Submitted attempts will appear here.</p></div> : null}
        </div>
      </div>
    );
  }

  if (requestedAssessmentId) {
    if (!requestedAssessment) {
      return (
        <div className="mx-auto max-w-3xl rounded-2xl border border-dashed border-white/15 p-10 text-center">
          <h1 className="text-xl font-semibold text-white">Assessment unavailable</h1>
          <p className="mt-2 text-sm text-slate-400">This test or paper is no longer active or is not assigned to your class.</p>
        </div>
      );
    }

    return (
      <div className="mx-auto max-w-3xl">
        <article className="rounded-2xl border border-emerald-300/20 bg-white/[0.05] p-8 text-center shadow-xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
            Active {requestedAssessment.kind}
          </p>
          <h1 className="mt-3 text-3xl font-semibold text-white">{requestedAssessment.title}</h1>
          <p className="mt-3 text-slate-400">
            {requestedAssessment.subject} · {requestedMcqs.length} MCQs · {requestedAssessment.durationMinutes ?? 45} minutes
          </p>
          {requestedMcqs.length ? (
            <>
              <p className="mt-6 text-sm text-slate-300">When you are ready, start the assessment. Questions will appear one at a time.</p>
              <p className="mt-3 text-xs text-slate-400">
                Your browser may ask to share your location with your teacher. If you deny access, you can still take the assessment.
              </p>
              <button
                className="mt-6 rounded-xl bg-emerald-300 px-6 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-200 disabled:cursor-wait disabled:opacity-60"
                disabled={starting}
                onClick={() => void startAssessment(requestedAssessment)}
                type="button"
              >
                {starting ? "Checking location and starting..." : `Start ${requestedAssessment.kind}`}
              </button>
            </>
          ) : (
            <p className="mt-6 text-sm text-amber-200">This assessment does not have any questions yet.</p>
          )}
        </article>
      </div>
    );
  }

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">{mode === "exam" ? "Monitored exam" : "Practice test"}</p>
      <h1 className="mt-2 text-3xl font-semibold text-white">{mode === "exam" ? "Active exams" : "Practice tests"}</h1>
      <p className="mt-2 text-slate-400">{mode === "exam" ? "The timer begins only after you select Start." : "Choose an active assessment to begin practice."}</p>
      <div className="mt-8 grid gap-5 md:grid-cols-2">
        {visibleAssessments.map((assessment) => {
          const assessmentMcqs = mcqs.filter((mcq) => mcq.assessmentId === assessment.id);
          return (
            <article className="rounded-2xl border border-white/10 bg-white/[0.05] p-5" key={assessment.id}>
              <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">{assessment.kind}</p>
              <h2 className="mt-2 text-xl font-semibold text-white">{assessment.title}</h2>
              <p className="mt-2 text-sm text-slate-400">{assessment.subject} · {assessmentMcqs.length} MCQs · {assessment.durationMinutes ?? 45} minutes</p>
              <button className="mt-5 w-full rounded-xl bg-cyan-300 px-4 py-3 text-sm font-semibold text-slate-950" onClick={() => startAssessment(assessment)} type="button">Start {mode === "exam" ? "exam" : "practice"}</button>
            </article>
          );
        })}
        {!visibleAssessments.length ? <div className="rounded-2xl border border-dashed border-white/15 p-12 text-center md:col-span-2"><p className="font-semibold text-white">No active assessments</p><p className="mt-2 text-sm text-slate-400">Your school or teacher has not activated one for your class yet.</p></div> : null}
      </div>
    </div>
  );
}
