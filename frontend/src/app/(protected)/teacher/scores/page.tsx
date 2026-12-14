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
  classId: string;
  marksPerQuestion: number;
  subjectiveMaximumMarks: number;
  passingPercentage?: number;
  canGrade?: boolean;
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
    subject: string;
    kind: "test" | "paper";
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

type AssessmentColumn = {
  id: string;
  title: string;
  subject: string;
  kind: "test" | "paper";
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
  const [allAssessments, setAllAssessments] = useState<AssessmentColumn[]>([]);
  const [savingSubjectiveId, setSavingSubjectiveId] = useState("");
  const [subjectiveInputs, setSubjectiveInputs] = useState<Record<string, string>>({});
  const [downloadingKind, setDownloadingKind] = useState<"test" | "paper" | "">("");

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
          classId: assessment.classId,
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

  const downloadCompletePdf = async (kind: "test" | "paper") => {
    if (!selectedAssessment) return;
    setDownloadingKind(kind);
    setError("");
    try {
      const report = await loadTeacherScoreReport({
        assessmentId,
        completeKind: kind,
      });
      if (report.error || !report.assessment) {
        setError(report.error ?? "Could not load complete scores.");
        return;
      }
      const schoolDetails = report.school;
      const classDetails = report.classDetails;
      if (!schoolDetails || !classDetails || !report.allAssessments.length) {
        setError("School, class, or assessment details are unavailable for this PDF.");
        return;
      }

      const assessments = report.allAssessments;
      const pageWidth = 297;
      const pageHeight = 210;
      const left = 10;
      const tableWidth = pageWidth - 2 * left;
      const rollWidth = 20;
      const nameWidth = 36;
      const overallWidths = [17, 15, 15];
      const overallWidth = overallWidths.reduce((sum, width) => sum + width, 0);
      const availableAssessmentWidth =
        pageWidth - 2 * left - rollWidth - nameWidth - overallWidth;
      const assessmentsPerPage = Math.max(
        1,
        Math.floor(availableAssessmentWidth / 38),
      );
      const assessmentGroups = Array.from(
        { length: Math.ceil(assessments.length / assessmentsPerPage) },
        (_, index) =>
          assessments.slice(
            index * assessmentsPerPage,
            (index + 1) * assessmentsPerPage,
          ),
      );
      const firstHeaderHeight = 9;
      const secondHeaderHeight = 9;
      const rowHeight = 9;
      const passingPercentage = report.assessment.passingPercentage ?? 40;
      const document = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
      });
      let y = 53;
      let assessmentColumnWidth = 0;
      let fontSize = 7;
      const subjectNames = [...new Set(assessments.map((item) => item.subject))];
      const reportSubject =
        subjectNames.length === 1
          ? subjectNames[0]
          : `All subjects · ${classDetails.name}`;
      const reportType = kind === "test" ? "TEST" : "PAPER";

      const drawPageHeader = (
        pageAssessments: AssessmentColumn[],
        groupIndex: number,
        pageWithinGroup: number,
      ) => {
        const topBandHeight = 27;
        document.setFillColor(8, 24, 48);
        document.rect(0, 0, pageWidth, topBandHeight, "F");
        if (schoolDetails.logoDataUrl) {
          try {
            document.addImage(schoolDetails.logoDataUrl, "PNG", left, 4, 19, 19);
          } catch (logoError) {
            console.error("School logo could not be added to score PDF:", logoError);
          }
        }
        const schoolTextX = schoolDetails.logoDataUrl ? left + 25 : left;
        document.setFont("helvetica", "bold");
        document.setFontSize(15);
        document.setTextColor(250, 190, 20);
        document.text(schoolDetails.name, schoolTextX, 12);
        const schoolContact = [
          schoolDetails.contactPhone,
          schoolDetails.contactEmail,
        ].filter(Boolean).join(" · ");
        if (schoolContact) {
          document.setFont("helvetica", "normal");
          document.setFontSize(7);
          document.setTextColor(226, 232, 240);
          document.text(
            document.splitTextToSize(schoolContact, pageWidth - schoolTextX - left),
            schoolTextX,
            20,
          );
        }

        document.setFont("helvetica", "bold");
        document.setFontSize(14);
        document.setTextColor(8, 24, 48);
        document.text(reportSubject, left, 36);
        document.setFontSize(9);
        document.text(reportType, pageWidth - left, 36, { align: "right" });
        document.setFont("helvetica", "normal");
        document.setFontSize(7);
        document.setTextColor(71, 85, 105);
        document.text(
          `${classDetails.name} · Section ${classDetails.section}`,
          left,
          43,
        );
        if (assessmentGroups.length > 1 || pageWithinGroup > 1) {
          const groupStart = groupIndex * assessmentsPerPage + 1;
          const groupEnd = Math.min(
            groupStart + pageAssessments.length - 1,
            assessments.length,
          );
          document.text(
            `Assessments ${groupStart}-${groupEnd} of ${assessments.length} · Page ${pageWithinGroup}`,
            pageWidth - left,
            43,
            { align: "right" },
          );
        }

        assessmentColumnWidth =
          availableAssessmentWidth / (pageAssessments.length * 2);
        fontSize = Math.max(5.5, Math.min(7, assessmentColumnWidth * 0.3));
        const tableTop = y;
        const mergedHeaderHeight = firstHeaderHeight + secondHeaderHeight;
        document.setFillColor(255, 235, 235);
        document.rect(left, tableTop, tableWidth, mergedHeaderHeight, "F");
        document.setDrawColor(203, 213, 225);
        document.setLineWidth(0.25);
        document.rect(left, tableTop, rollWidth, mergedHeaderHeight);
        document.rect(left + rollWidth, tableTop, nameWidth, mergedHeaderHeight);
        document.setTextColor(8, 24, 48);
        document.setFont("helvetica", "bold");
        document.setFontSize(fontSize);
        document.text("Roll No.", left + 2, tableTop + 10);
        document.text("Student", left + rollWidth + 2, tableTop + 10);
        let x = left + rollWidth + nameWidth;
        for (const assessment of pageAssessments) {
          document.rect(x, tableTop, assessmentColumnWidth * 2, firstHeaderHeight);
          document.rect(
            x,
            tableTop + firstHeaderHeight,
            assessmentColumnWidth,
            secondHeaderHeight,
          );
          document.rect(
            x + assessmentColumnWidth,
            tableTop + firstHeaderHeight,
            assessmentColumnWidth,
            secondHeaderHeight,
          );
          const columnTitle = subjectNames.length > 1
            ? `${assessment.subject} · ${assessment.title}`
            : assessment.title;
          document.text(
            document.splitTextToSize(columnTitle, assessmentColumnWidth * 2 - 3),
            x + 1.5,
            tableTop + 6,
            { maxWidth: assessmentColumnWidth * 2 - 3 },
          );
          document.setFont("helvetica", "normal");
          document.setFontSize(Math.max(5, fontSize - 0.5));
          document.text("MCQ + Subj.", x + 1, tableTop + firstHeaderHeight + 6);
          document.text(
            "Score / Max",
            x + assessmentColumnWidth + 1,
            tableTop + firstHeaderHeight + 6,
          );
          document.setFont("helvetica", "bold");
          document.setFontSize(fontSize);
          x += assessmentColumnWidth * 2;
        }
        document.rect(x, tableTop, overallWidth, firstHeaderHeight);
        let overallX = x;
        for (const [index, width] of overallWidths.entries()) {
          document.rect(
            overallX,
            tableTop + firstHeaderHeight,
            width,
            secondHeaderHeight,
          );
          if (index > 0) {
            document.line(overallX, tableTop, overallX, tableTop + firstHeaderHeight);
          }
          overallX += width;
        }
        document.text("Overall", x + 2, tableTop + 6);
        document.setFont("helvetica", "normal");
        document.setFontSize(Math.max(5, fontSize - 0.5));
        document.text("Score / Max", x + 1, tableTop + firstHeaderHeight + 6);
        document.text(
          "%",
          x + overallWidths[0] + 1,
          tableTop + firstHeaderHeight + 6,
        );
        document.text(
          "Position",
          x + overallWidths[0] + overallWidths[1] + 1,
          tableTop + firstHeaderHeight + 6,
        );
        document.setFont("helvetica", "normal");
        document.setTextColor(15, 23, 42);
        y = tableTop + mergedHeaderHeight;
      };

      for (const [groupIndex, pageAssessments] of assessmentGroups.entries()) {
        let pageWithinGroup = 1;
        if (groupIndex > 0) document.addPage("a4", "landscape");
        drawPageHeader(pageAssessments, groupIndex, pageWithinGroup);
        for (const [index, row] of report.attempts.entries()) {
          if (y + rowHeight > pageHeight - 7) {
            document.addPage("a4", "landscape");
            pageWithinGroup += 1;
            y = 53;
            drawPageHeader(pageAssessments, groupIndex, pageWithinGroup);
          }
          const failed = row.allTestsPercentage < passingPercentage;
          document.setFillColor(
            failed ? 254 : index % 2 === 0 ? 248 : 255,
            failed ? 205 : index % 2 === 0 ? 250 : 255,
            failed ? 211 : index % 2 === 0 ? 252 : 255,
          );
          document.rect(left, y, tableWidth, rowHeight, "F");
          document.setDrawColor(226, 232, 240);
          document.line(left, y + rowHeight, pageWidth - left, y + rowHeight);
          document.setFontSize(fontSize);
          document.setTextColor(
            failed ? 127 : 20,
            failed ? 29 : 30,
            failed ? 29 : 45,
          );
          document.text(row.rollNumber || "—", left + 1.5, y + 6, {
            maxWidth: rollWidth - 3,
          });
          document.text(row.name, left + rollWidth + 1.5, y + 6, {
            maxWidth: nameWidth - 3,
          });
          let scoreX = left + rollWidth + nameWidth;
          for (const assessment of pageAssessments) {
            const score = row.testScores.find(
              (item) => item.assessmentId === assessment.id,
            );
            document.text(
              score ? `${score.mcqScore} + ${score.subjectiveMarks}` : "Absent",
              scoreX + 1.5,
              y + 6,
              { maxWidth: assessmentColumnWidth - 3 },
            );
            document.text(
              score ? `${score.score} / ${score.totalMarks}` : "0",
              scoreX + assessmentColumnWidth + 1.5,
              y + 6,
              { maxWidth: assessmentColumnWidth - 3 },
            );
            scoreX += assessmentColumnWidth * 2;
          }
          document.text(
            `${row.allTestsScore} / ${row.allTestsTotalMarks}`,
            scoreX + 1.5,
            y + 6,
            { maxWidth: overallWidths[0] - 3 },
          );
          document.text(`${row.allTestsPercentage}%`, scoreX + overallWidths[0] + 1.5, y + 6, {
            maxWidth: overallWidths[1] - 3,
          });
          document.text(
            `#${row.allTestsPosition}`,
            scoreX + overallWidths[0] + overallWidths[1] + 1.5,
            y + 6,
            { maxWidth: overallWidths[2] - 3 },
          );
          y += rowHeight;
        }
      }

      const scopeName = classDetails.name
        .trim()
        .replace(/[^a-z0-9]+/gi, "-")
        .replace(/^-|-$/g, "")
        .toLowerCase();
      document.save(
        `${scopeName || "class"}-${kind === "test" ? "test-series" : "papers"}-scores.pdf`,
      );
    } catch (downloadError) {
      console.error("Complete score PDF could not be generated:", downloadError);
      setError(
        downloadError instanceof Error
          ? `Could not generate the complete PDF: ${downloadError.message}`
          : "Could not generate the complete PDF.",
      );
    } finally {
      setDownloadingKind("");
    }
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
            Review assessment scores. Class teachers can view every subject for their assigned classes.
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
                {assessment.subject} · {assessment.title} · {assessment.kind}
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
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          className="rounded-xl bg-cyan-300 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-200 disabled:cursor-wait disabled:opacity-50"
          disabled={
            !selectedAssessment ||
            downloadingKind !== "" ||
            !allAssessments.some((assessment) => assessment.kind === "test")
          }
          onClick={() => void downloadCompletePdf("test")}
          type="button"
        >
          {downloadingKind === "test" ? "Preparing test-series PDF..." : "Download complete test-series PDF"}
        </button>
        <button
          className="rounded-xl border border-cyan-300/40 px-4 py-3 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-300/10 disabled:cursor-wait disabled:opacity-50"
          disabled={
            !selectedAssessment ||
            downloadingKind !== "" ||
            !allAssessments.some((assessment) => assessment.kind === "paper")
          }
          onClick={() => void downloadCompletePdf("paper")}
          type="button"
        >
          {downloadingKind === "paper" ? "Preparing papers PDF..." : "Download complete papers PDF"}
        </button>
        <p className="text-xs text-slate-500">
          Downloads include all scores in the selected class and do not use the date filters above.
        </p>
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
                          disabled={!selectedAssessment?.canGrade || !selectedAssessment?.subjectiveMaximumMarks || savingSubjectiveId === row.id}
                          max={selectedAssessment?.subjectiveMaximumMarks ?? 0}
                          min="0"
                          onChange={(event) => setSubjectiveInputs((current) => ({ ...current, [row.id]: event.target.value }))}
                          step="0.01"
                          type="number"
                          value={subjectiveInputs[row.id] ?? row.subjectiveMarks}
                        />
                        <button
                          className="rounded-lg border border-cyan-300/30 px-2 text-xs font-semibold text-cyan-100 disabled:opacity-40"
                          disabled={!selectedAssessment?.canGrade || !selectedAssessment?.subjectiveMaximumMarks || savingSubjectiveId === row.id}
                          onClick={() => void saveSubjectiveMarks(row)}
                          type="button"
                        >
                          {savingSubjectiveId === row.id ? "Saving" : "Save"}
                        </button>
                      </div>
                      <span className="text-xs text-slate-500">
                        / {selectedAssessment?.subjectiveMaximumMarks ?? 0}
                        {!selectedAssessment?.canGrade ? " · view only" : ""}
                      </span>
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
