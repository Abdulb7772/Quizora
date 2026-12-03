"use client";

import Link from "next/link";
import { jsPDF } from "jspdf";
import { useCallback, useEffect, useState } from "react";

import { loadTeacherAssessments, loadTeacherScoreReport } from "../tests/db-actions";

type AssessmentOption = {
  id: string;
  title: string;
  subject: string;
  kind: "test" | "paper";
};

type ScoreRow = {
  id: string;
  studentId: string;
  name: string;
  rollNumber: string;
  attemptNumber: number;
  attemptCount: number;
  status: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  submittedAt: string;
};

const fieldClass =
  "mt-2 h-11 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 text-white";

export default function TeacherScoresPage() {
  const [assessments, setAssessments] = useState<AssessmentOption[]>([]);
  const [assessmentId, setAssessmentId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [rows, setRows] = useState<ScoreRow[]>([]);
  const [selectedAssessment, setSelectedAssessment] =
    useState<AssessmentOption | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const loadAssessments = async () => {
      try {
        const result = await loadTeacherAssessments();
        if (cancelled) return;
        if (result.error) {
          setError(result.error);
          setLoading(false);
          return;
        }
        const options = result.assessments.map((assessment) => ({
          id: assessment.id,
          title: assessment.title,
          subject: assessment.subject,
          kind: assessment.kind,
        }));
        const requestedId = new URLSearchParams(window.location.search).get("assessmentId");
        setAssessments(options);
        setAssessmentId(
          options.some((assessment) => assessment.id === requestedId)
            ? requestedId ?? ""
            : options[0]?.id ?? "",
        );
        setLoading(false);
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? `Could not load assessments: ${loadError.message}`
              : "Could not load assessments.",
          );
          setLoading(false);
        }
      }
    };
    void loadAssessments();
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshScores = useCallback(async () => {
    if (!assessmentId) {
      setRows([]);
      setSelectedAssessment(null);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const startOfFromDate = fromDate
        ? new Date(`${fromDate}T00:00:00`)
        : null;
      const startOfDayAfterToDate = toDate
        ? new Date(`${toDate}T00:00:00`)
        : null;
      startOfDayAfterToDate?.setDate(startOfDayAfterToDate.getDate() + 1);
      const result = await loadTeacherScoreReport({
        assessmentId,
        ...(startOfFromDate
          ? { fromDate: startOfFromDate.toISOString() }
          : {}),
        ...(startOfDayAfterToDate
          ? { toDateExclusive: startOfDayAfterToDate.toISOString() }
          : {}),
      });
      if (result.error || !result.assessment) {
        setError(result.error ?? "Could not load assessment scores.");
        setRows([]);
        setSelectedAssessment(null);
        return;
      }
      setRows(result.attempts);
      setSelectedAssessment(result.assessment);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? `Could not load scores: ${loadError.message}`
          : "Could not load scores.",
      );
      setRows([]);
      setSelectedAssessment(null);
    } finally {
      setLoading(false);
    }
  }, [assessmentId, fromDate, toDate]);

  useEffect(() => {
    const timeout = window.setTimeout(() => void refreshScores(), 0);
    return () => window.clearTimeout(timeout);
  }, [refreshScores]);

  const downloadPdf = () => {
    if (!selectedAssessment) return;
    const document = new jsPDF({ unit: "mm", format: "a4" });
    const left = 15;
    const bottom = 282;
    let y = 18;
    document.setFontSize(18);
    document.text("Student assessment scores", left, y);
    y += 10;
    document.setFontSize(12);
    document.text(selectedAssessment.title, left, y);
    y += 7;
    document.setFontSize(9);
    document.text(
      `${selectedAssessment.subject} · ${selectedAssessment.kind} · ${rows.length} attempts`,
      left,
      y,
    );
    y += 6;
    document.text(
      `Date filter: ${fromDate || "Any"} to ${toDate || "Any"}`,
      left,
      y,
    );
    y += 10;
    document.setFontSize(8);
    document.setFont("helvetica", "bold");
    document.text("Attempt · Student · Roll number · Score · Status · Submitted", left, y);
    y += 6;
    document.setFont("helvetica", "normal");

    for (const row of rows) {
      const line = `#${row.attemptNumber} of ${row.attemptCount} · ${row.name} · ${row.rollNumber} · ${row.score}/${row.totalQuestions} (${row.percentage}%) · ${row.status.replace(/-/g, " ")} · ${new Date(row.submittedAt).toLocaleString()}`;
      const wrapped = document.splitTextToSize(line, 180);
      if (y + wrapped.length * 4.5 > bottom) {
        document.addPage();
        y = 18;
      }
      document.text(wrapped, left, y);
      y += wrapped.length * 4.5 + 2;
    }

    const filename = selectedAssessment.title
      .trim()
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase();
    document.save(`${filename || "assessment"}-scores.pdf`);
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">
            Assessment results
          </p>
          <h1 className="mt-2 text-3xl font-semibold text-white">Student scores</h1>
          <p className="mt-2 text-slate-400">
            Review every recorded student attempt and filter results by submission date.
          </p>
        </div>
        <Link
          className="rounded-xl border border-white/10 px-4 py-3 text-sm font-semibold text-slate-200 hover:border-cyan-300/40"
          href="/teacher/tests"
        >
          Back to tests and papers
        </Link>
      </div>

      <div className="mt-8 grid gap-4 rounded-2xl border border-white/10 bg-white/[0.06] p-5 md:grid-cols-4">
        <label className="text-sm font-medium text-slate-200">
          Test or paper
          <select
            className={fieldClass}
            onChange={(event) => setAssessmentId(event.target.value)}
            value={assessmentId}
          >
            <option value="">Select assessment</option>
            {assessments.map((assessment) => (
              <option key={assessment.id} value={assessment.id}>
                {assessment.title}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-200">
          From date
          <input
            className={fieldClass}
            max={toDate || undefined}
            onChange={(event) => setFromDate(event.target.value)}
            type="date"
            value={fromDate}
          />
        </label>
        <label className="text-sm font-medium text-slate-200">
          To date
          <input
            className={fieldClass}
            min={fromDate || undefined}
            onChange={(event) => setToDate(event.target.value)}
            type="date"
            value={toDate}
          />
        </label>
        <div className="flex items-end">
          <button
            className="h-11 w-full rounded-xl bg-cyan-300 px-4 text-sm font-semibold text-slate-950 transition hover:bg-cyan-200 disabled:opacity-50"
            disabled={!rows.length || loading || !selectedAssessment}
            onClick={downloadPdf}
            type="button"
          >
            Download filtered PDF
          </button>
        </div>
      </div>

      {error ? (
        <p className="mt-5 text-sm font-semibold text-red-400" role="alert">{error}</p>
      ) : null}
      <section className="mt-8 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.06]">
        <div className="border-b border-white/10 p-5">
          <h2 className="text-lg font-semibold text-white">
            {selectedAssessment?.title ?? "Assessment results"}
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            {loading ? "Loading scores..." : `${rows.length} student attempts`}
          </p>
        </div>
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-950/30 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-4">Student</th>
                  <th className="px-5 py-4">Roll number</th>
                  <th className="px-5 py-4">Attempt</th>
                  <th className="px-5 py-4">Score</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4 text-right">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="px-5 py-4 font-semibold text-white">{row.name}</td>
                    <td className="px-5 py-4 text-slate-300">{row.rollNumber}</td>
                    <td className="px-5 py-4 text-slate-300">
                      {row.attemptNumber} of {row.attemptCount}
                    </td>
                    <td className="px-5 py-4 font-semibold text-cyan-200">
                      {row.score} / {row.totalQuestions} ({row.percentage}%)
                    </td>
                    <td className="px-5 py-4 capitalize text-slate-300">
                      {row.status.replace(/-/g, " ")}
                    </td>
                    <td className="px-5 py-4 text-right text-slate-400">
                      {new Date(row.submittedAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="p-8 text-center text-sm text-slate-400">
            {loading
              ? "Loading score records..."
              : assessmentId
                ? "No student attempts match the selected date range."
                : "Create an assessment to view student scores."}
          </p>
        )}
      </section>
    </div>
  );
}
