"use client";

import Link from "next/link";
import { jsPDF } from "jspdf";
import { useCallback, useEffect, useState } from "react";

import {
  loadTeacherAssessments,
  loadTeacherScoreReport,
  saveTeacherSubjectiveMarks,
} from "../tests/db-actions";

type AssessmentOption = {
  id: string;
  title: string;
  subject: string;
  kind: "test" | "paper";
  marksPerQuestion: number;
  subjectiveMaximumMarks: number;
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
  mcqScore: number;
  subjectiveMarks: number;
  totalQuestions: number;
  totalMarks: number;
  percentage: number;
  submittedAt: string;
  position: number;
  testScores: Array<{
    assessmentId: string;
    title: string;
    attempts: number;
    mcqScore: number;
    subjectiveMarks: number;
    score: number;
    totalMarks: number;
    percentage: number;
  }>;
  allTestsScore: number;
  allTestsTotalMarks: number;
  allTestsPercentage: number;
  allTestsPosition: number;
};

type AssessmentColumn = { id: string; title: string };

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
  const [allAssessments, setAllAssessments] = useState<AssessmentColumn[]>([]);
  const [savingSubjectiveId, setSavingSubjectiveId] = useState("");
  const [subjectiveInputs, setSubjectiveInputs] = useState<Record<string, string>>({});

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
          marksPerQuestion: assessment.marksPerQuestion ?? 1,
          subjectiveMaximumMarks: assessment.subjectiveMaximumMarks ?? 0,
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
      setAllAssessments(result.allAssessments);
      setSubjectiveInputs(Object.fromEntries(
        result.attempts.map((row) => [row.id, String(row.subjectiveMarks)]),
      ));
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
    const document = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    const left = 8;
    const pageWidth = document.internal.pageSize.getWidth();
    const pageHeight = document.internal.pageSize.getHeight();
    const tests = allAssessments.length
      ? allAssessments
      : [{ id: selectedAssessment.id, title: selectedAssessment.title }];
    const nameWidth = Math.min(42, (pageWidth - 16) * 0.22);
    const finalWidth = Math.min(48, (pageWidth - nameWidth - 16) * 0.25);
    const availableTestWidth = pageWidth - 2 * left - nameWidth - finalWidth;
    const testsPerPage = Math.max(1, Math.floor(availableTestWidth / 48));
    const testGroups = Array.from(
      { length: Math.ceil(tests.length / testsPerPage) },
      (_, index) => tests.slice(index * testsPerPage, (index + 1) * testsPerPage),
    );
    const headerHeight = 16;
    const rowHeight = 9;
    let y = 30;
    let testWidth = 0;
    let fontSize = 8;
    const drawHeader = (pageTests: AssessmentColumn[]) => {
      testWidth = availableTestWidth / (pageTests.length * 2);
      fontSize = Math.max(5, Math.min(8, testWidth * 0.38));
      document.setFillColor(8, 24, 48);
      document.rect(left, y, nameWidth, headerHeight, "F");
      document.setTextColor(255, 255, 255);
      document.setFontSize(fontSize);
      document.text("Student", left + 2, y + 9);
      let x = left + nameWidth;
      for (const test of pageTests) {
        document.setFillColor(8, 24, 48);
        document.rect(x, y, testWidth * 2, 8, "F");
        document.text(document.splitTextToSize(test.title, testWidth * 2 - 2), x + 1, y + 4, {
          maxWidth: testWidth * 2 - 2,
        });
        document.setFillColor(18, 45, 70);
        document.rect(x, y + 8, testWidth, 8, "F");
        document.rect(x + testWidth, y + 8, testWidth, 8, "F");
        document.text("MCQ + sub.", x + 1, y + 13);
        document.text("Total", x + testWidth + 1, y + 13);
        x += testWidth * 2;
      }
      document.setFillColor(8, 24, 48);
      document.rect(x, y, finalWidth, headerHeight, "F");
      document.text("All tests: total / % / rank", x + 1, y + 9);
      document.setTextColor(15, 23, 42);
      y += headerHeight;
    };

    document.setFontSize(15);
    document.setTextColor(8, 24, 48);
    document.text("Student assessment grading list", left, 12);
    document.setFontSize(8);
    document.text(`Class/subject: ${selectedAssessment.subject} · Filtered by date: ${fromDate || "Any"} to ${toDate || "Any"}`, left, 19);
    for (const [groupIndex, pageTests] of testGroups.entries()) {
      if (groupIndex > 0) {
        document.addPage("a4", "landscape");
        y = 10;
        document.setFontSize(8);
        document.text(
          `Assessments ${groupIndex * testsPerPage + 1}-${Math.min((groupIndex + 1) * testsPerPage, tests.length)} of ${tests.length}`,
          left,
          y,
        );
        y += 6;
      }
      drawHeader(pageTests);
      for (const [index, row] of rows.entries()) {
        if (y + rowHeight > pageHeight - 8) {
          document.addPage("a4", "landscape");
          y = 10;
          document.setFontSize(8);
          document.text(
            `Assessments ${groupIndex * testsPerPage + 1}-${Math.min((groupIndex + 1) * testsPerPage, tests.length)} of ${tests.length}`,
            left,
            y,
          );
          y += 6;
          drawHeader(pageTests);
        }
        if (index % 2 === 0) {
          document.setFillColor(241, 245, 249);
          document.rect(left, y, pageWidth - 2 * left, rowHeight, "F");
        }
        document.setFontSize(fontSize);
        document.setTextColor(20, 30, 45);
        document.text(document.splitTextToSize(`${row.name} · ${row.rollNumber} · ${row.attemptCount} attempts`, nameWidth - 2), left + 1, y + 5);
        let x = left + nameWidth;
        for (const test of pageTests) {
          const score = row.testScores.find((item) => item.assessmentId === test.id);
          document.text(
            score ? `${score.mcqScore} + ${score.subjectiveMarks}` : "—",
            x + 1,
            y + 5,
            { maxWidth: testWidth - 2 },
          );
          document.text(
            score ? `${score.score} / ${score.totalMarks} (${score.percentage}%)` : "—",
            x + testWidth + 1,
            y + 5,
            { maxWidth: testWidth - 2 },
          );
          x += testWidth * 2;
        }
        document.text(`${row.allTestsScore} / ${row.allTestsTotalMarks} · ${row.allTestsPercentage}% · #${row.allTestsPosition}`, x + 1, y + 5, { maxWidth: finalWidth - 2 });
        y += rowHeight;
      }
    }

    const filename = selectedAssessment.title
      .trim()
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase();
    document.save(`${filename || "assessment"}-grading-list.pdf`);
  };

  const saveSubjectiveMarks = async (row: ScoreRow) => {
    const marks = Number(subjectiveInputs[row.id]);
    if (!Number.isFinite(marks) || marks < 0 || marks > (selectedAssessment?.subjectiveMaximumMarks ?? 0)) {
      setError(`Subjective marks must be between 0 and ${selectedAssessment?.subjectiveMaximumMarks ?? 0}.`);
      return;
    }
    setSavingSubjectiveId(row.id);
    setError("");
    try {
      const result = await saveTeacherSubjectiveMarks({
        assessmentId,
        attemptId: row.id,
        marks,
      });
      if (result.error) {
        setError(result.error);
      } else {
        await refreshScores();
      }
    } catch (saveError) {
      console.error("Subjective marks could not be saved:", saveError);
      setError(
        saveError instanceof Error
          ? `Subjective marks could not be saved: ${saveError.message}`
          : "Subjective marks could not be saved.",
      );
    } finally {
      setSavingSubjectiveId("");
    }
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
            {loading ? "Loading scores..." : `${rows.length} students · ${selectedAssessment?.marksPerQuestion ?? 1} marks per MCQ`}
          </p>
        </div>
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-950/30 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-4">Student</th>
                  <th className="px-5 py-4">Roll number</th>
                  <th className="px-5 py-4">Attempts</th>
                  <th className="px-5 py-4">MCQ marks</th>
                  <th className="px-5 py-4">Subjective marks</th>
                  <th className="px-5 py-4">Total obtained</th>
                  <th className="px-5 py-4">Test %</th>
                  <th className="px-5 py-4">Position</th>
                  <th className="px-5 py-4">All tests total</th>
                  <th className="px-5 py-4">All tests %</th>
                  <th className="px-5 py-4">Overall position</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="px-5 py-4 font-semibold text-white">{row.name}</td>
                    <td className="px-5 py-4 text-slate-300">{row.rollNumber}</td>
                    <td className="px-5 py-4 font-semibold text-cyan-200">
                      {row.attemptCount}
                    </td>
                    <td className="px-5 py-4 text-slate-200">{row.mcqScore} / {(selectedAssessment?.marksPerQuestion ?? 1) * row.totalQuestions}</td>
                    <td className="px-5 py-4">
                      <div className="flex min-w-36 gap-2">
                        <input
                          aria-label={`Subjective marks for ${row.name}`}
                          className="h-9 w-20 rounded-lg border border-white/10 bg-slate-950/50 px-2 text-white"
                          disabled={!selectedAssessment?.subjectiveMaximumMarks || savingSubjectiveId === row.id}
                          max={selectedAssessment?.subjectiveMaximumMarks ?? 0}
                          min="0"
                          onChange={(event) => setSubjectiveInputs((current) => ({ ...current, [row.id]: event.target.value }))}
                          step="0.01"
                          type="number"
                          value={subjectiveInputs[row.id] ?? row.subjectiveMarks}
                        />
                        <button
                          className="rounded-lg border border-cyan-300/30 px-2 text-xs font-semibold text-cyan-100 disabled:opacity-40"
                          disabled={!selectedAssessment?.subjectiveMaximumMarks || savingSubjectiveId === row.id}
                          onClick={() => void saveSubjectiveMarks(row)}
                          type="button"
                        >
                          {savingSubjectiveId === row.id ? "Saving" : "Save"}
                        </button>
                      </div>
                      <span className="text-xs text-slate-500">/ {selectedAssessment?.subjectiveMaximumMarks ?? 0}</span>
                    </td>
                    <td className="px-5 py-4 font-semibold text-cyan-200">{row.score} / {row.totalMarks}</td>
                    <td className="px-5 py-4 text-slate-300">{row.percentage}%</td>
                    <td className="px-5 py-4 text-slate-300">#{row.position}</td>
                    <td className="px-5 py-4 text-slate-300">{row.allTestsScore} / {row.allTestsTotalMarks}</td>
                    <td className="px-5 py-4 text-slate-300">{row.allTestsPercentage}%</td>
                    <td className="px-5 py-4 text-slate-300">#{row.allTestsPosition}</td>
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
