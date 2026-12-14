"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import {
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  WidthType,
} from "docx";
import mammoth from "mammoth";

import type { SchoolClass, SchoolTeacher } from "@/lib/school-admin-data";
import type { TeacherAssessment, TeacherMcq } from "@/lib/teacher-data";
import { uploadMcqFile } from "../mcqs/actions";
import { saveTeacherMcqs } from "../mcqs/db-actions";
import { loadTeacherMcqs } from "../mcqs/db-actions";
import {
  loadTeacherAssignmentContext,
  loadTeacherAssessments,
} from "../tests/db-actions";
import { parseAnswerKey } from "./answer-key-import";

const optionLabels = ["A", "B", "C", "D"];

export default function TeacherAnswersPage() {
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [teacher, setTeacher] = useState<SchoolTeacher | null>(null);
  const [assessments, setAssessments] = useState<TeacherAssessment[]>([]);
  const [mcqs, setMcqs] = useState<TeacherMcq[]>([]);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState("");
  const [notice, setNotice] = useState("");
  const [importingAnswerKey, setImportingAnswerKey] = useState(false);
  const [uploadedAnswerKeyUrl, setUploadedAnswerKeyUrl] = useState("");

  useEffect(() => {
    void Promise.all([
      loadTeacherAssignmentContext(),
      loadTeacherAssessments(),
      loadTeacherMcqs(),
    ]).then(([contextResult, assessmentResult, mcqResult]) => {
      if (contextResult.error || assessmentResult.error || mcqResult.error) {
        setNotice(
          contextResult.error ??
            assessmentResult.error ??
            mcqResult.error ??
            "Could not load teacher data.",
        );
        return;
      }
      setTeacher(contextResult.teacher);
      setClasses(contextResult.classes);
      setAssessments(assessmentResult.assessments);
      setMcqs(mcqResult.mcqs);
      setSelectedAssessmentId(assessmentResult.assessments[0]?.id ?? "");
    }).catch((error: unknown) => {
      console.error("Teacher answer data could not be loaded:", error);
      setNotice("Could not load teacher answer data.");
    });
  }, []);

  const teacherAssessments = useMemo(
    () =>
      assessments.filter(
        (assessment) =>
          Boolean(
            teacher &&
              (teacher.classAssignments?.some(
                (assignment) =>
                  assignment.classId === assessment.classId &&
                  assignment.subjects.includes(assessment.subject),
              ) ??
                (assessment.classId === teacher.classId &&
                  teacher.subjects.includes(assessment.subject))),
          ),
      ),
    [assessments, teacher],
  );
  const selectedAssessment = teacherAssessments.find((item) => item.id === selectedAssessmentId);
  const selectedClass = classes.find((item) => item.id === selectedAssessment?.classId);
  const assignedMcqs = mcqs.filter((item) => item.assessmentId === selectedAssessmentId);

  const saveAnswer = async (mcqId: string, value: string) => {
    const correctOption = value === "" ? undefined : Number(value);
    const nextMcqs = mcqs.map((mcq) =>
      mcq.id === mcqId ? { ...mcq, correctOption } : mcq,
    );
    const updatedMcq = nextMcqs.find((mcq) => mcq.id === mcqId);
    if (!updatedMcq) return;
    try {
      const result = await saveTeacherMcqs({ mcqs: [updatedMcq] });
      if (result.error) {
        setNotice(`Could not save answer: ${result.error}`);
        return;
      }
      setMcqs(nextMcqs);
      setNotice("Answer saved.");
    } catch (error) {
      setNotice(
        error instanceof Error
          ? `Could not save answer: ${error.message}`
          : "Could not save answer.",
      );
    }
  };

  const downloadAnswerKeyTemplate = async () => {
    if (!assignedMcqs.length) {
      setNotice("Add MCQs before downloading an answer-key template.");
      return;
    }

    const columnCount = Math.min(10, assignedMcqs.length);
    const rows: TableRow[] = [];
    for (let start = 0; start < assignedMcqs.length; start += columnCount) {
      const cells = Array.from({ length: columnCount }, (_, columnIndex) => {
        const questionNumber = start + columnIndex + 1;
        const text = questionNumber <= assignedMcqs.length
          ? `${questionNumber}. ____`
          : "";
        return new TableCell({
          children: [new Paragraph({ text })],
          width: { size: Math.floor(9000 / columnCount), type: WidthType.DXA },
        });
      });
      rows.push(new TableRow({ children: cells }));
    }

    const document = new Document({
      sections: [{
        children: [
          new Paragraph({ text: `${selectedAssessment?.title ?? "Assessment"} Answer Key` }),
          new Paragraph("Replace each blank with A, B, C, or D. Keep the question numbers unchanged."),
          new Table({
            rows,
            width: { size: 9000, type: WidthType.DXA },
            columnWidths: Array(columnCount).fill(Math.floor(9000 / columnCount)),
          }),
        ],
      }],
    });
    const blob = await Packer.toBlob(document);
    const url = URL.createObjectURL(blob);
    const anchor = window.document.createElement("a");
    anchor.href = url;
    anchor.download = "quizora-answer-key-template.docx";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const importAnswerKeyFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !selectedAssessment) return;
    if (file.size === 0 || file.size > 10 * 1024 * 1024) {
      setNotice("Answer-key file must be 10 MB or smaller.");
      return;
    }

    setImportingAnswerKey(true);
    setNotice("");
    try {
      let text: string;
      if (file.name.toLowerCase().endsWith(".docx")) {
        text = (await mammoth.extractRawText({
          arrayBuffer: await file.arrayBuffer(),
        })).value;
      } else if (file.name.toLowerCase().endsWith(".pdf")) {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.mjs`;
        const pdf = await pdfjs.getDocument({
          data: await file.arrayBuffer(),
        }).promise;
        const pages: string[] = [];
        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
          const page = await pdf.getPage(pageNumber);
          const content = await page.getTextContent();
          pages.push(content.items.map((item) => ("str" in item ? item.str : "")).join("\n"));
        }
        text = pages.join("\n");
      } else {
        throw new Error("Choose a .docx Word file or a .pdf file.");
      }

      const parsedAnswers = parseAnswerKey(text);
      const invalidQuestionNumber = [...parsedAnswers.keys()].find(
        (questionNumber) => questionNumber > assignedMcqs.length,
      );
      if (invalidQuestionNumber) {
        throw new Error(
          `Question ${invalidQuestionNumber} is outside this assessment's ${assignedMcqs.length} MCQs.`,
        );
      }
      const updates = assignedMcqs.flatMap((mcq, index) => {
        const answer = parsedAnswers.get(index + 1);
        return answer === undefined ? [] : [{ ...mcq, correctOption: answer }];
      });
      if (!updates.length) {
        throw new Error("The answer key does not contain any question numbers from this assessment.");
      }

      const uploadedFile = await uploadMcqFile(file);
      const result = await saveTeacherMcqs({ mcqs: updates });
      if (result.error) {
        setNotice(result.error);
        return;
      }
      const updatesById = new Map(updates.map((mcq) => [mcq.id, mcq.correctOption]));
      setMcqs((current) =>
        current.map((mcq) =>
          updatesById.has(mcq.id)
            ? { ...mcq, correctOption: updatesById.get(mcq.id) }
            : mcq,
        ),
      );
      setUploadedAnswerKeyUrl(uploadedFile.secureUrl);
      setNotice(`${updates.length} answer${updates.length === 1 ? "" : "s"} imported successfully.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The answer-key file could not be imported.");
    } finally {
      setImportingAnswerKey(false);
    }
  };

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">Question bank</p>
      <h1 className="mt-2 text-3xl font-semibold text-white">Add answers</h1>
      <p className="mt-2 text-slate-400">Choose a test or paper, then select the correct option for each MCQ.</p>

      <section className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-5 shadow-xl shadow-slate-950/10">
          <h2 className="text-lg font-semibold text-white">Tests and papers</h2>
          <p className="mt-1 text-sm text-slate-400">Select one to manage its answers.</p>
          <div className="mt-5 space-y-3">
            {teacherAssessments.map((assessment) => {
              const assessmentClass = classes.find((item) => item.id === assessment.classId);
              const active = assessment.id === selectedAssessmentId;
              return (
                <button
                  className={`w-full rounded-xl border p-4 text-left transition ${active ? "border-cyan-300/50 bg-cyan-300/10" : "border-white/10 bg-slate-950/20 hover:border-cyan-300/30"}`}
                  key={assessment.id}
                  onClick={() => {
                    setSelectedAssessmentId(assessment.id);
                    setNotice("");
                  }}
                  type="button"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="font-semibold text-white">{assessment.title}</span>
                    <span className="rounded-full border border-white/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-cyan-200">{assessment.kind}</span>
                  </div>
                  <p className="mt-2 text-sm text-slate-400">{assessmentClass?.name ?? "Class"} · {assessment.subject}</p>
                </button>
              );
            })}
            {!teacherAssessments.length ? (
              <div className="rounded-xl border border-dashed border-white/15 p-6 text-center">
                <p className="font-semibold text-white">No tests or papers found</p>
                <p className="mt-1 text-sm text-slate-400">Create one first, then return here to add answers.</p>
              </div>
            ) : null}
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-5 shadow-xl shadow-slate-950/10">
          {selectedAssessment ? (
            <>
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">{selectedAssessment.kind}</p>
                  <h2 className="mt-1 text-xl font-semibold text-white">{selectedAssessment.title}</h2>
                  <p className="mt-1 text-sm text-slate-400">{selectedClass?.name} · {selectedAssessment.subject} · {assignedMcqs.length} MCQs</p>
                </div>
                {notice ? <p className="text-sm text-cyan-200">{notice}</p> : null}
              </div>
              <section className="mt-5 rounded-xl border border-cyan-300/20 bg-cyan-300/[0.04] p-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h3 className="font-semibold text-white">Import answer key</h3>
                    <p className="mt-1 text-xs leading-5 text-slate-400">
                      Upload a Word or PDF table with numbered entries such as 21. A, 22. B.
                    </p>
                  </div>
                  <button
                    className="shrink-0 rounded-lg border border-white/10 px-3 py-2 text-sm font-semibold text-slate-200 hover:border-cyan-300/40 hover:text-white"
                    onClick={() => void downloadAnswerKeyTemplate()}
                    type="button"
                  >
                    Download Word template
                  </button>
                </div>
                <label className="mt-4 block cursor-pointer rounded-xl border border-dashed border-cyan-300/30 bg-cyan-300/[0.05] p-4 text-center text-sm font-semibold text-cyan-100 hover:bg-cyan-300/10">
                  {importingAnswerKey ? "Reading answer-key file..." : "Choose .docx or .pdf answer key"}
                  <input
                    accept=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="sr-only"
                    disabled={importingAnswerKey}
                    onChange={importAnswerKeyFile}
                    type="file"
                  />
                </label>
                {uploadedAnswerKeyUrl ? (
                  <a
                    className="mt-3 inline-block text-xs font-semibold text-cyan-200 underline underline-offset-4"
                    href={uploadedAnswerKeyUrl}
                    rel="noreferrer"
                    target="_blank"
                  >
                    Open uploaded answer key
                  </a>
                ) : null}
                {notice ? (
                  <p className="mt-3 text-sm text-cyan-100" role="status">{notice}</p>
                ) : null}
              </section>
              {assignedMcqs.length ? (
                <div className="mt-5 overflow-x-auto rounded-xl border border-white/10">
                  <table className="w-full min-w-[620px] text-left text-sm">
                    <thead className="bg-slate-950/40 text-xs uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="px-4 py-3">#</th>
                        <th className="px-4 py-3">Question and options</th>
                        <th className="w-48 px-4 py-3">Correct option</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {assignedMcqs.map((mcq, index) => (
                        <tr className="align-top" key={mcq.id}>
                          <td className="px-4 py-4 font-semibold text-slate-400">{index + 1}</td>
                          <td className="px-4 py-4">
                            {mcq.scenarioText || mcq.scenarioImageUrl ? (
                              <div className="mb-3 rounded-lg border border-cyan-300/20 bg-cyan-300/[0.05] p-3">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-cyan-200">
                                  Scenario
                                </p>
                                {mcq.scenarioText ? (
                                  <p className="mt-2 whitespace-pre-wrap text-sm leading-5 text-slate-300">
                                    {mcq.scenarioText}
                                  </p>
                                ) : null}
                                {mcq.scenarioImageUrl ? (
                                  <Image
                                    alt="Scenario"
                                    className="mt-2 max-h-48 w-auto rounded object-contain"
                                    height={360}
                                    src={mcq.scenarioImageUrl}
                                    unoptimized
                                    width={540}
                                  />
                                ) : null}
                              </div>
                            ) : null}
                            <p className="font-medium text-white">{mcq.question}</p>
                            <div className="mt-3 grid gap-2 text-xs text-slate-400 sm:grid-cols-2">
                              {mcq.options.map((option, optionIndex) => (
                                <span key={`${mcq.id}-${optionIndex}`}>{optionLabels[optionIndex]}. {option}</span>
                              ))}
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            <select
                              className="h-10 w-full rounded-lg border border-white/10 bg-slate-950/50 px-3 text-white outline-none focus:border-cyan-300/60"
                              onChange={(event) => saveAnswer(mcq.id, event.target.value)}
                              value={mcq.correctOption ?? ""}
                            >
                              <option value="">Select option</option>
                              {optionLabels.map((label, optionIndex) => (
                                <option key={label} value={optionIndex}>{label} - {mcq.options[optionIndex]}</option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="mt-5 rounded-xl border border-dashed border-white/15 p-8 text-center">
                  <p className="font-semibold text-white">No MCQs added yet</p>
                  <p className="mt-1 text-sm text-slate-400">Add questions from the question bank first.</p>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-400">Select a test or paper to manage its answers.</p>
          )}
        </div>
      </section>
    </div>
  );
}
