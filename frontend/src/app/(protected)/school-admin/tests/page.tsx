"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";

import { loadSchoolAdminAssessmentData } from "@/app/(protected)/school-admin/tests/actions";
import { showError } from "@/lib/toast";

type AssessmentData = Awaited<
  ReturnType<typeof loadSchoolAdminAssessmentData>
>;
type SchoolClass = AssessmentData["classes"][number];
type SchoolAssessment = AssessmentData["assessments"][number];

function classLabel(classGroup: SchoolClass) {
  return `${classGroup.name} — Section ${classGroup.section}`;
}

export default function TestsPage() {
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [assessments, setAssessments] = useState<SchoolAssessment[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void loadSchoolAdminAssessmentData().then((result) => {
      if (result.error) {
        showError(result.error);
      } else {
        setClasses(result.classes);
        setAssessments(result.assessments);
      }
      setLoading(false);
    }).catch((error: unknown) => {
      console.error("School assessments could not be loaded:", error);
      showError("School assessments could not be loaded.");
      setLoading(false);
    });
  }, []);

  const selectedClass = classes.find((item) => item.id === selectedClassId);
  const selectedAssessment = assessments.find(
    (item) => item.id === selectedAssessmentId,
  );
  const classAssessments = useMemo(
    () => assessments.filter((item) => item.classId === selectedClassId),
    [assessments, selectedClassId],
  );

  if (loading) {
    return <div className="min-h-96" aria-hidden="true" />;
  }

  if (selectedClass && selectedAssessment) {
    const scores = selectedAssessment.attempts;
    const average = scores.length
      ? Math.round(
          scores.reduce((sum, attempt) => sum + attempt.percentage, 0) /
            scores.length,
        )
      : 0;
    return (
      <div>
        <button
          className="mb-6 text-sm font-semibold text-cyan-200 hover:text-white"
          onClick={() => setSelectedAssessmentId(null)}
          type="button"
        >
          ← Back to {selectedClass.name} tests
        </button>
        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">
              {classLabel(selectedClass)}
            </p>
            <h1 className="mt-2 text-3xl font-semibold text-white">
              {selectedAssessment.title}
            </h1>
            <p className="mt-2 text-slate-400">
              {selectedAssessment.subject} · {selectedAssessment.kind} ·{" "}
              {selectedAssessment.durationMinutes} min
            </p>
          </div>
          <div className="rounded-xl border border-cyan-300/20 bg-cyan-300/10 px-4 py-3 text-right">
            <p className="text-xs uppercase tracking-wider text-cyan-200/70">
              Average score
            </p>
            <p className="mt-1 text-2xl font-bold text-white">{average}%</p>
          </div>
        </header>

        <section className="mt-8" aria-labelledby="student-scores-heading">
          <div className="mb-4 flex items-baseline justify-between gap-4">
            <h2 className="text-xl font-semibold text-white" id="student-scores-heading">
              Student attempts
            </h2>
            <span className="text-sm text-slate-400">
              {scores.length} completed attempts
            </span>
          </div>
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.05] shadow-xl shadow-slate-950/10 backdrop-blur-md">
            {scores.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="border-b border-white/10 bg-slate-950/30 text-xs uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-4 font-medium">Student</th>
                      <th className="px-5 py-4 font-medium">Roll number</th>
                      <th className="px-5 py-4 font-medium">Attempt</th>
                      <th className="px-5 py-4 font-medium">Score</th>
                      <th className="px-5 py-4 font-medium">Status</th>
                      <th className="px-5 py-4 text-right font-medium">Submitted</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {scores.map((attempt) => (
                      <tr className="text-slate-300" key={attempt.id}>
                        <td className="px-5 py-4 font-semibold text-white">
                          {attempt.studentName}
                        </td>
                        <td className="px-5 py-4 font-mono">{attempt.rollNumber}</td>
                        <td className="px-5 py-4">#{attempt.attemptNumber}</td>
                        <td className="px-5 py-4 font-semibold text-cyan-200">
                          {attempt.score} / {attempt.totalMarks ?? attempt.total} marks · {attempt.percentage}%
                        </td>
                        <td className="px-5 py-4 capitalize">{attempt.status.replace("-", " ")}</td>
                        <td className="px-5 py-4 text-right">
                          {attempt.submittedAt
                            ? new Date(attempt.submittedAt).toLocaleString()
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="p-8 text-center text-sm text-slate-400">
                No students have completed this assessment yet.
              </p>
            )}
          </div>
        </section>

        <section className="mt-8" aria-labelledby="test-paper-heading">
          <div className="mb-4">
            <h2 className="text-xl font-semibold text-white" id="test-paper-heading">
              Questions and answer key
            </h2>
          </div>
          <div className="space-y-4">
            {selectedAssessment.questions.map((question, index) => (
              <article
                className="rounded-2xl border border-white/10 bg-white/[0.05] p-5 backdrop-blur-md"
                key={question.id}
              >
                <div className="flex gap-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cyan-300/10 text-sm font-bold text-cyan-200">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    {question.scenarioText || question.scenarioImageUrl ? (
                      <div className="mb-3 rounded-lg border border-cyan-300/20 bg-cyan-300/[0.05] p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-cyan-200">
                          Scenario
                        </p>
                        {question.scenarioText ? (
                          <p className="mt-2 whitespace-pre-wrap text-sm leading-5 text-slate-300">
                            {question.scenarioText}
                          </p>
                        ) : null}
                        {question.scenarioImageUrl ? (
                          <Image
                            alt="Scenario"
                            className="mt-2 max-h-48 w-auto rounded object-contain"
                            height={360}
                            src={question.scenarioImageUrl}
                            unoptimized
                            width={540}
                          />
                        ) : null}
                      </div>
                    ) : null}
                    <h3 className="font-semibold text-white">
                      {question.question}{" "}
                      <span className="text-xs font-normal text-cyan-200">
                        ({selectedAssessment.marksPerQuestion ?? 1}{" "}
                        {selectedAssessment.marksPerQuestion === 1 ? "mark" : "marks"})
                      </span>
                    </h3>
                    <div className="mt-4 grid gap-2 sm:grid-cols-2">
                      {question.options.map((option, optionIndex) => (
                        <div
                          className={`rounded-lg border px-3 py-2 text-sm ${
                            question.correctOption === optionIndex
                              ? "border-emerald-300/30 bg-emerald-300/10 text-emerald-200"
                              : "border-white/10 bg-slate-950/20 text-slate-400"
                          }`}
                          key={`${question.id}-${optionIndex}`}
                        >
                          {option}
                          {question.correctOption === optionIndex
                            ? " · Correct answer"
                            : ""}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </article>
            ))}
            {!selectedAssessment.questions.length ? (
              <p className="rounded-2xl border border-white/10 bg-white/[0.05] p-6 text-sm text-slate-400">
                This assessment does not have any saved questions.
              </p>
            ) : null}
          </div>
        </section>
      </div>
    );
  }

  if (selectedClass) {
    return (
      <div>
        <button
          className="mb-6 text-sm font-semibold text-cyan-200 hover:text-white"
          onClick={() => setSelectedClassId(null)}
          type="button"
        >
          ← Back to classes
        </button>
        <header>
          <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">
            Examinations
          </p>
          <h1 className="mt-2 text-3xl font-semibold text-white">
            {classLabel(selectedClass)}
          </h1>
          <p className="mt-2 text-slate-400">
            Assessments and completed student scores for this class.
          </p>
        </header>
        {classAssessments.length ? (
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {classAssessments.map((assessment) => (
              <button
                className="rounded-2xl border border-white/10 bg-white/[0.05] p-5 text-left shadow-xl transition hover:border-cyan-300/40 hover:bg-cyan-300/[0.06]"
                key={assessment.id}
                onClick={() => setSelectedAssessmentId(assessment.id)}
                type="button"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-white">{assessment.title}</h2>
                    <p className="mt-1 text-sm text-slate-400">
                      {assessment.subject} · {assessment.kind} · {assessment.durationMinutes} min
                    </p>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                    assessment.active
                      ? "bg-emerald-300/10 text-emerald-200"
                      : "bg-slate-300/10 text-slate-300"
                  }`}>
                    {assessment.active ? "Active" : "Ended"}
                  </span>
                </div>
                <p className="mt-4 text-sm text-cyan-200">
                  {assessment.attempts.length} completed attempts · View scores →
                </p>
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-8 rounded-2xl border border-dashed border-white/15 bg-white/[0.04] p-12 text-center">
            <h2 className="font-semibold text-white">No assessments for this class</h2>
            <p className="mt-2 text-sm text-slate-400">
              Assessments assigned to this class will appear here.
            </p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <header>
        <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">
          Examinations
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-white">View assessments</h1>
        <p className="mt-2 text-slate-400">
          Choose a class to review its assessments and student performance.
        </p>
      </header>
      {classes.length ? (
        <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {classes.map((classGroup) => {
            const count = assessments.filter(
              (assessment) => assessment.classId === classGroup.id,
            ).length;
            return (
              <button
                className="group rounded-2xl border border-white/10 bg-white/[0.05] p-5 text-left shadow-xl transition hover:-translate-y-1 hover:border-cyan-300/40 hover:bg-cyan-300/[0.08]"
                key={classGroup.id}
                onClick={() => setSelectedClassId(classGroup.id)}
                type="button"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">
                      Section {classGroup.section}
                    </p>
                    <h2 className="mt-2 text-xl font-semibold text-white">
                      {classGroup.name}
                    </h2>
                  </div>
                  <span className="rounded-full bg-cyan-300/10 px-2.5 py-1 text-xs font-semibold text-cyan-200">
                    {count} {count === 1 ? "assessment" : "assessments"}
                  </span>
                </div>
                <p className="mt-5 text-sm text-slate-400">
                  {classGroup.subjects.join(" · ")}
                </p>
                <p className="mt-4 text-sm font-semibold text-cyan-200 transition group-hover:text-white">
                  View class assessments →
                </p>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="mt-8 rounded-2xl border border-dashed border-white/15 bg-white/[0.04] p-8 text-center text-sm text-slate-400">
          No classes are available in your school yet.
        </p>
      )}
    </div>
  );
}
