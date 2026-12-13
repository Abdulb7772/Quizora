"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { ErrorMessage, Field, Form, Formik } from "formik";
import { Document, HeadingLevel, Packer, Paragraph } from "docx";
import mammoth from "mammoth";
import * as Yup from "yup";

import { uploadMcqFile, uploadScenarioImage } from "./actions";
import {
  deleteTeacherMcq,
  loadTeacherMcqs,
  saveTeacherMcqs,
} from "./db-actions";
import {
  loadTeacherAssignmentContext,
  loadTeacherAssessments,
} from "../tests/db-actions";
import type { SchoolClass, SchoolTeacher } from "@/lib/school-admin-data";
import type { TeacherAssessment, TeacherMcq } from "@/lib/teacher-data";
import { textField } from "@/lib/validation";

const optionLabels = ["A", "B", "C", "D"];
const importFields = ["QUESTION", "OPTION A", "OPTION B", "OPTION C", "OPTION D", "MARKS (optional)"];

const mcqSchema = Yup.object({
  question: textField("Question", 2000, 5),
  options: Yup.array()
    .of(
      Yup.string()
        .trim()
        .min(1, "Provide an answer option.")
        .max(500, "Options must be 500 characters or less."),
    )
    .length(4)
    .test("unique", "Each answer option must be different.", (options) => {
      const cleaned = (options ?? [])
        .map((option) => (option ?? "").trim().toLowerCase())
        .filter(Boolean);
      return new Set(cleaned).size === cleaned.length;
    }),
  marks: Yup.number()
    .typeError("Marks must be a number.")
    .min(0.01, "Marks must be greater than zero.")
    .max(1000, "Marks cannot exceed 1000.")
    .test(
      "decimal-places",
      "Marks can have up to two decimal places.",
      (value) =>
        value === undefined ||
        Math.abs(value * 100 - Math.round(value * 100)) < 1e-8,
    ),
});

const bulkSchema = Yup.object({
  bulkText: Yup.string()
    .trim()
    .required("Paste at least one MCQ line.")
    .test(
      "rows",
      "Use one MCQ per line: Question | Option A | Option B | Option C | Option D | Marks (optional)",
      (value) => {
        const rows = (value ?? "")
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean);
        return (
          rows.length > 0 &&
          rows.every((row) => {
            const parts = row.split("|").map((part) => part.trim());
            return (
              (parts.length === 5 || parts.length === 6) &&
              parts.slice(0, 5).every(Boolean) &&
              (parts.length === 5 ||
                (/^\d+(?:\.\d{1,2})?$/.test(parts[5]) &&
                  Number(parts[5]) > 0 &&
                  Number(parts[5]) <= 1000))
            );
          })
        );
      },
    ),
});

type McqFormValues = {
  question: string;
  options: string[];
  marks: number;
};

type ScenarioFormValues = {
  enabled: boolean;
  id: string;
  text: string;
  imageUrl: string;
};

const emptyMcq: McqFormValues = {
  question: "",
  options: ["", "", "", ""],
  marks: 1,
};
const emptyScenario: ScenarioFormValues = {
  enabled: false,
  id: "",
  text: "",
  imageUrl: "",
};

type ImportedMcq = {
  question: string;
  options: string[];
  marks: number;
};

function parseImportedMcqs(text: string): ImportedMcq[] {
  const normalizedText = text.replace(/\u00a0/g, " ").replace(/\r/g, "");
  const questionPattern = /\*{0,2}\s*QUESTION(?:\s+\d+)?\s*:\s*\*{0,2}\s*/gi;
  const questionMatches = [...normalizedText.matchAll(questionPattern)];
  const parsed: ImportedMcq[] = [];

  for (let index = 0; index < questionMatches.length; index += 1) {
    const questionMatch = questionMatches[index];
    const blockStart = (questionMatch.index ?? 0) + questionMatch[0].length;
    const blockEnd = questionMatches[index + 1]?.index ?? normalizedText.length;
    const block = normalizedText
      .slice(blockStart, blockEnd)
      .replace(/Copy the block above[\s\S]*$/i, "");
    const optionPattern = /\*{0,2}\s*OPTION ([A-D])\s*:\s*\*{0,2}\s*/gi;
    const optionMatches = [...block.matchAll(optionPattern)];
    if (optionMatches.length < 4 || optionMatches.slice(0, 4).some((match, optionIndex) => match[1] !== optionLabels[optionIndex])) continue;
    const marksPattern = /\*{0,2}\s*MARKS\s*:\s*\*{0,2}\s*/gi;
    const marksMatches = [...block.matchAll(marksPattern)];
    const marksMatch = marksMatches[marksMatches.length - 1];

    const firstFieldIndex = Math.min(
      optionMatches[0].index ?? block.length,
      marksMatch?.index ?? block.length,
    );
    const question = block.slice(0, firstFieldIndex).replace(/\s+/g, " ").trim();
    const options = optionMatches.slice(0, 4).map((match, optionIndex) => {
      const start = (match.index ?? 0) + match[0].length;
      const end = Math.min(
        optionMatches[optionIndex + 1]?.index ?? block.length,
        marksMatch?.index ?? block.length,
      );
      return block.slice(start, end).replace(/\s+/g, " ").trim();
    });
    const marksText = marksMatch
      ? block.slice((marksMatch.index ?? 0) + marksMatch[0].length).trim()
      : "1";
    if (
      !/^\d+(?:\.\d{1,2})?$/.test(marksText) ||
      Number(marksText) <= 0 ||
      Number(marksText) > 1000
    ) {
      throw new Error("Each MARKS value must be greater than zero and at most 1000, with up to two decimal places.");
    }
    parsed.push({ question, options, marks: Number(marksText) });
  }

  if (
    !parsed.length ||
    parsed.some(
      (item) =>
        !item.question ||
        item.options.some((option) => !option),
    )
  ) {
    throw new Error(
      `No valid MCQs found. Use the template fields: ${importFields.join(", ")}.`,
    );
  }
  return parsed;
}

export default function UploadedMcqsPage() {
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [teacher, setTeacher] = useState<SchoolTeacher | null>(null);
  const [assessments, setAssessments] = useState<TeacherAssessment[]>([]);
  const [mcqs, setMcqs] = useState<TeacherMcq[]>([]);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState("");
  const [mcqValues, setMcqValues] = useState<McqFormValues>(emptyMcq);
  const [scenario, setScenario] = useState<ScenarioFormValues>(emptyScenario);
  const [editingMcqId, setEditingMcqId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [importing, setImporting] = useState(false);
  const [uploadingScenarioImage, setUploadingScenarioImage] = useState(false);
  const [uploadedFileUrl, setUploadedFileUrl] = useState("");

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
      console.error("Teacher MCQ data could not be loaded:", error);
      setNotice("Could not load teacher MCQ data.");
    });
  }, []);

  const teacherAssessments = useMemo(
    () =>
      assessments.filter(
        (assessment) =>
          Boolean(
            teacher &&
              assessment.classId === teacher.classId &&
              teacher.subjects.includes(assessment.subject),
          ),
      ),
    [assessments, teacher],
  );
  const selectedAssessment = teacherAssessments.find((item) => item.id === selectedAssessmentId);
  const selectedClass = classes.find((item) => item.id === selectedAssessment?.classId);
  const assignedMcqs = mcqs.filter((item) => item.assessmentId === selectedAssessmentId);

  const scenarioFields = () => ({
    scenarioId: scenario.id,
    ...(scenario.text.trim() ? { scenarioText: scenario.text.trim() } : {}),
    ...(scenario.imageUrl ? { scenarioImageUrl: scenario.imageUrl } : {}),
  });
  const hasScenarioContent = () => Boolean(scenario.text.trim() || scenario.imageUrl);

  const saveMcq = async (
    values: McqFormValues,
    helpers: { setStatus: (message: string) => void; setSubmitting: (value: boolean) => void },
  ) => {
    if (!selectedAssessment) {
      helpers.setStatus("Select a test or paper first.");
      helpers.setSubmitting(false);
      return;
    }
    if (scenario.enabled && !hasScenarioContent()) {
      helpers.setStatus("Add scenario text or upload a scenario image first.");
      helpers.setSubmitting(false);
      return;
    }

    const nextMcqs = editingMcqId
      ? mcqs.map((item) => {
          const isEditedQuestion = item.id === editingMcqId;
          const sharesEditedScenario =
            scenario.enabled && item.scenarioId === scenario.id;
          if (!isEditedQuestion && !sharesEditedScenario) return item;
          return {
            id: item.id,
            assessmentId: item.assessmentId,
            question: isEditedQuestion ? values.question.trim() : item.question,
            options: isEditedQuestion
              ? values.options.map((option) => option.trim())
              : item.options,
            marks: isEditedQuestion ? values.marks : (item.marks ?? 1),
            ...(item.correctOption !== undefined
              ? { correctOption: item.correctOption }
              : {}),
            ...(scenario.enabled ? scenarioFields() : {}),
          };
        })
      : [
          ...mcqs,
          {
            id: `mcq-${crypto.randomUUID()}`,
            assessmentId: selectedAssessment.id,
            question: values.question.trim(),
            options: values.options.map((option) => option.trim()),
            marks: values.marks,
            ...(scenario.enabled ? scenarioFields() : {}),
          },
        ];
    const result = await saveTeacherMcqs({
      mcqs: nextMcqs.filter((mcq) => mcq.assessmentId === selectedAssessment.id),
    });
    if (result.error) {
      helpers.setStatus(result.error);
      helpers.setSubmitting(false);
      return;
    }
    setMcqs(nextMcqs);
    setMcqValues(emptyMcq);
    setEditingMcqId(null);
    setNotice(editingMcqId ? "MCQ updated." : "MCQ added to the selected test/paper.");
    helpers.setSubmitting(false);
  };

  const addBulkMcqs = async (
    bulkText: string,
    helpers: { setStatus: (message: string) => void; setSubmitting: (value: boolean) => void; resetForm: () => void },
  ) => {
    if (!selectedAssessment) {
      helpers.setStatus("Select a test or paper first.");
      helpers.setSubmitting(false);
      return;
    }
    if (scenario.enabled && !hasScenarioContent()) {
      helpers.setStatus("Add scenario text or upload a scenario image first.");
      helpers.setSubmitting(false);
      return;
    }

    const rows = bulkText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const parsed = rows.map((row) => row.split("|").map((part) => part.trim()));
    const added = parsed.map(([prompt, ...rowParts]) => ({
      id: `mcq-${crypto.randomUUID()}`,
      assessmentId: selectedAssessment.id,
      question: prompt,
      options: rowParts.slice(0, 4),
      marks: rowParts[4] === undefined ? 1 : Number(rowParts[4]),
      ...(scenario.enabled ? scenarioFields() : {}),
    }));
    const nextMcqs = [...mcqs, ...added];
    const result = await saveTeacherMcqs({ mcqs: added });
    if (result.error) {
      helpers.setStatus(result.error);
      helpers.setSubmitting(false);
      return;
    }
    setMcqs(nextMcqs);
    helpers.resetForm();
    setNotice(`${added.length} MCQ${added.length === 1 ? "" : "s"} added.`);
    helpers.setSubmitting(false);
  };

  const editMcq = (mcq: TeacherMcq) => {
    setEditingMcqId(mcq.id);
    setMcqValues({
      question: mcq.question,
      options: [...mcq.options, "", "", "", ""].slice(0, 4),
      marks: mcq.marks ?? 1,
    });
    setScenario(
      mcq.scenarioId
        ? {
            enabled: true,
            id: mcq.scenarioId,
            text: mcq.scenarioText ?? "",
            imageUrl: mcq.scenarioImageUrl ?? "",
          }
        : emptyScenario,
    );
    setNotice("");
  };

  const startNewScenario = () => {
    setEditingMcqId(null);
    setMcqValues(emptyMcq);
    setScenario({
      enabled: true,
      id: `scenario-${crypto.randomUUID()}`,
      text: "",
      imageUrl: "",
    });
    setNotice("");
  };

  const handleScenarioImageUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setUploadingScenarioImage(true);
    setNotice("");
    try {
      const uploadedImage = await uploadScenarioImage(file);
      setScenario((current) => ({ ...current, imageUrl: uploadedImage.secureUrl }));
      setNotice("Scenario image uploaded.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Scenario image upload failed.");
    } finally {
      setUploadingScenarioImage(false);
    }
  };

  const deleteMcq = async (mcqId: string) => {
    const result = await deleteTeacherMcq({ id: mcqId });
    if (result.error) {
      setNotice(result.error);
      return;
    }
    const nextMcqs = mcqs.filter((item) => item.id !== mcqId);
    setMcqs(nextMcqs);
    if (editingMcqId === mcqId) {
      setEditingMcqId(null);
      setMcqValues(emptyMcq);
    }
    setNotice("MCQ deleted.");
  };

  const downloadImportTemplate = async () => {
    const document = new Document({
      sections: [{
        children: [
          new Paragraph({ text: "Quizora MCQ Import Template", heading: HeadingLevel.HEADING_1 }),
          new Paragraph("Fill one block per MCQ. Keep the field names unchanged."),
          ...[
            ["QUESTION", "What is the capital of France?"],
            ["OPTION A", "Rome"],
            ["OPTION B", "Paris"],
            ["OPTION C", "Berlin"],
            ["OPTION D", "Madrid"],
            ["MARKS", "1"],
          ].map(([label, value]) => new Paragraph(`${label}: ${value}`)),
          new Paragraph(""),
          new Paragraph("Copy the block above for each additional MCQ. Change MARKS if needed (default is 1). Save this Word file and upload it, or export it as a PDF before uploading. Add correct answers later from the Add answers page."),
        ],
      }],
    });
    const blob = await Packer.toBlob(document);
    const url = URL.createObjectURL(blob);
    const anchor = window.document.createElement("a");
    anchor.href = url;
    anchor.download = "quizora-mcq-import-template.docx";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const importMcqs = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !selectedAssessment) {
      if (!selectedAssessment) setNotice("Select a test or paper before uploading MCQs.");
      return;
    }
    if (scenario.enabled && !hasScenarioContent()) {
      setNotice("Add scenario text or upload a scenario image before importing.");
      return;
    }

    setImporting(true);
    try {
      const uploadedFile = await uploadMcqFile(file);
      setUploadedFileUrl(uploadedFile.secureUrl);
      let text: string;
      if (file.name.toLowerCase().endsWith(".docx")) {
        text = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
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

      const imported = parseImportedMcqs(text);
      const added = imported.map((item) => ({
        ...item,
        id: `mcq-${crypto.randomUUID()}`,
        assessmentId: selectedAssessment.id,
        ...(scenario.enabled ? scenarioFields() : {}),
      }));
      const nextMcqs = [...mcqs, ...added];
      const result = await saveTeacherMcqs({ mcqs: added });
      if (result.error) {
        setNotice(result.error);
        return;
      }
      setMcqs(nextMcqs);
      setNotice(`${added.length} MCQ${added.length === 1 ? "" : "s"} imported successfully.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The file could not be imported.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div>
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">Question bank</p>
          <h1 className="mt-2 text-3xl font-semibold text-white">Add MCQs to a test or paper</h1>
          <p className="mt-2 text-slate-400">Choose a created assessment, then build its question bank.</p>
        </div>
        <Link className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-slate-200 hover:border-cyan-300/40 hover:text-white" href="/teacher/tests">
          Create test/paper
        </Link>
      </div>

      <section className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-5 shadow-xl shadow-slate-950/10">
          <h2 className="text-lg font-semibold text-white">Created tests and papers</h2>
          <p className="mt-1 text-sm text-slate-400">Select one to add or review its MCQs.</p>
          <div className="mt-5 space-y-3">
            {teacherAssessments.map((assessment) => {
              const assessmentClass = classes.find((item) => item.id === assessment.classId);
              const count = mcqs.filter((item) => item.assessmentId === assessment.id).length;
              return (
                <button
                  className={`w-full rounded-xl border p-4 text-left transition ${selectedAssessmentId === assessment.id ? "border-cyan-300/60 bg-cyan-300/10" : "border-white/10 bg-slate-950/20 hover:border-white/25"}`}
                  key={assessment.id}
                  onClick={() => {
                    setSelectedAssessmentId(assessment.id);
                    setEditingMcqId(null);
                    setMcqValues(emptyMcq);
                    setScenario(emptyScenario);
                    setNotice("");
                  }}
                  type="button"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">{assessment.kind}</p>
                      <h3 className="mt-1 font-semibold text-white">{assessment.title}</h3>
                    </div>
                    <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs text-slate-300">{count} MCQs</span>
                  </div>
                  <p className="mt-2 text-sm text-slate-400">{assessmentClass?.name ?? "Class"} · {assessment.subject}</p>
                </button>
              );
            })}
            {!teacherAssessments.length ? (
              <div className="rounded-xl border border-dashed border-white/15 p-6 text-center">
                <p className="font-semibold text-white">No tests or papers found</p>
                <p className="mt-1 text-sm text-slate-400">Create one first, then return here to add MCQs.</p>
              </div>
            ) : null}
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-5 shadow-xl shadow-slate-950/10">
          {selectedAssessment ? (
            <>
              <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">{selectedAssessment.kind}</p>
              <h2 className="mt-1 text-xl font-semibold text-white">{selectedAssessment.title}</h2>
              <p className="mt-1 text-sm text-slate-400">
                {selectedClass?.name} · {selectedAssessment.subject} · {assignedMcqs.length} MCQs ·{" "}
                {assignedMcqs.reduce((sum, mcq) => sum + (mcq.marks ?? 1), 0)} marks
              </p>
              <section className="mt-5 rounded-xl border border-cyan-300/20 bg-cyan-300/[0.04] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-white">Scenario context</h3>
                    <p className="mt-1 text-xs text-slate-400">
                      Add a passage or image once, then add all related MCQs to the same scenario.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {scenario.enabled ? (
                      <>
                        <button
                          className="rounded-lg border border-cyan-300/30 px-3 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-300/10"
                          onClick={startNewScenario}
                          type="button"
                        >
                          Start new scenario
                        </button>
                        <button
                          className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5"
                          onClick={() => setScenario(emptyScenario)}
                          type="button"
                        >
                          End scenario
                        </button>
                      </>
                    ) : (
                      <button
                        className="rounded-lg border border-cyan-300/30 px-3 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-300/10"
                        onClick={() => setScenario({
                          enabled: true,
                          id: `scenario-${crypto.randomUUID()}`,
                          text: "",
                          imageUrl: "",
                        })}
                        type="button"
                      >
                        Start scenario group
                      </button>
                    )}
                  </div>
                </div>
                {scenario.enabled ? (
                  <div className="mt-4 space-y-3">
                    <label className="block text-sm font-medium text-slate-200">
                      Scenario / passage
                      <textarea
                        className="mt-2 min-h-24 w-full rounded-xl border border-white/10 bg-slate-950/40 px-4 py-3 text-white outline-none focus:border-cyan-300/60"
                        maxLength={10000}
                        onChange={(event) =>
                          setScenario((current) => ({ ...current, text: event.target.value }))
                        }
                        placeholder="Write the shared scenario shown with every MCQ in this group"
                        value={scenario.text}
                      />
                    </label>
                    <label className="inline-flex cursor-pointer items-center rounded-lg border border-white/10 px-3 py-2 text-sm font-semibold text-slate-200 hover:border-cyan-300/30">
                      {uploadingScenarioImage ? "Uploading image..." : scenario.imageUrl ? "Replace scenario image" : "Upload scenario image"}
                      <input
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        disabled={uploadingScenarioImage}
                        onChange={handleScenarioImageUpload}
                        type="file"
                      />
                    </label>
                    {scenario.imageUrl ? (
                      <div className="space-y-2">
                        <Image
                          alt="Scenario context"
                          className="max-h-64 w-auto rounded-lg border border-white/10 object-contain"
                          height={480}
                          src={scenario.imageUrl}
                          unoptimized
                          width={720}
                        />
                        <button
                          className="block text-xs font-semibold text-rose-200 hover:text-white"
                          onClick={() => setScenario((current) => ({ ...current, imageUrl: "" }))}
                          type="button"
                        >
                          Remove scenario image
                        </button>
                      </div>
                    ) : null}
                    <p className="text-xs text-slate-400">
                      Add MCQs below to attach them to this scenario. Start a new scenario before adding a different context.
                    </p>
                  </div>
                ) : null}
              </section>
              <Formik<McqFormValues>
                initialValues={mcqValues}
                validationSchema={mcqSchema}
                enableReinitialize
                onSubmit={(values, { setStatus, setSubmitting }) => saveMcq(values, { setStatus, setSubmitting })}
              >
                {({ isSubmitting, status }) => (
                  <Form className="mt-5 border-t border-white/10 pt-5" noValidate>
                    <label className="block text-sm font-medium text-slate-200">
                      Question
                      <Field as="textarea" className="mt-2 min-h-24 w-full rounded-xl border border-white/10 bg-slate-950/40 px-4 py-3 text-white outline-none focus:border-cyan-300/60" name="question" placeholder="Write the question" />
                      <ErrorMessage name="question">
                        {(message) => <span className="mt-1 block text-xs text-rose-300" role="alert">{message}</span>}
                      </ErrorMessage>
                    </label>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      {optionLabels.map((label, index) => (
                        <label className="text-sm font-medium text-slate-200" key={label}>
                          Option {label}
                          <Field className="mt-2 h-11 w-full rounded-xl border border-white/10 bg-slate-950/40 px-4 text-white outline-none focus:border-cyan-300/60" name={`options[${index}]`} placeholder={`Option ${label}`} />
                          <ErrorMessage name={`options[${index}]`}>
                            {(message) => <span className="mt-1 block text-xs text-rose-300" role="alert">{message}</span>}
                          </ErrorMessage>
                        </label>
                      ))}
                    </div>
                    <ErrorMessage name="options">
                      {(message) => <span className="mt-2 block text-xs text-rose-300" role="alert">{message}</span>}
                    </ErrorMessage>
                    <label className="mt-4 block max-w-xs text-sm font-medium text-slate-200">
                      Marks for this MCQ
                      <Field
                        className="mt-2 h-11 w-full rounded-xl border border-white/10 bg-slate-950/40 px-4 text-white outline-none focus:border-cyan-300/60"
                        min="0.01"
                        max="1000"
                        name="marks"
                        step="0.01"
                        type="number"
                      />
                      <ErrorMessage name="marks">
                        {(message) => <span className="mt-1 block text-xs text-rose-300" role="alert">{message}</span>}
                      </ErrorMessage>
                    </label>
                    {status ? <p className="mt-4 rounded-xl border border-rose-300/20 bg-rose-300/10 px-4 py-3 text-sm text-rose-100" role="alert">{status}</p> : null}
                    <div className="mt-5 flex flex-wrap gap-3">
                      <button className="rounded-xl bg-cyan-300 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-cyan-200 disabled:opacity-60" disabled={isSubmitting} type="submit">{editingMcqId ? "Update MCQ" : `Add MCQ to ${selectedAssessment.kind}`}</button>
                      {editingMcqId ? <button className="rounded-xl border border-white/10 px-5 py-3 text-sm font-semibold text-slate-300 hover:bg-white/5" onClick={() => { setEditingMcqId(null); setMcqValues(emptyMcq); }} type="button">Cancel edit</button> : null}
                    </div>
                  </Form>
                )}
              </Formik>
              <Formik<{ bulkText: string }>
                initialValues={{ bulkText: "" }}
                validationSchema={bulkSchema}
                onSubmit={(values, { setStatus, setSubmitting, resetForm }) => addBulkMcqs(values.bulkText, { setStatus, setSubmitting, resetForm })}
              >
                {({ isSubmitting, status }) => (
                  <Form className="mt-6 border-t border-white/10 pt-5" noValidate>
                    <h3 className="font-semibold text-white">Add multiple MCQs at once</h3>
                    <p className="mt-1 text-xs leading-5 text-slate-400">One per line: Question | Option A | Option B | Option C | Option D | Marks (optional; defaults to 1)</p>
                    <Field as="textarea" className="mt-3 min-h-32 w-full rounded-xl border border-white/10 bg-slate-950/40 px-4 py-3 font-mono text-sm text-white outline-none focus:border-cyan-300/60" name="bulkText" placeholder={"What is 2 + 2? | 3 | 4 | 5 | 6 | 2\nCapital of France? | Rome | Paris | Berlin | Madrid"} />
                    <ErrorMessage name="bulkText">
                      {(message) => <span className="mt-1 block text-xs text-rose-300" role="alert">{message}</span>}
                    </ErrorMessage>
                    {status ? <p className="mt-3 rounded-xl border border-rose-300/20 bg-rose-300/10 px-4 py-3 text-sm text-rose-100" role="alert">{status}</p> : null}
                    <button className="mt-3 rounded-xl border border-cyan-300/30 bg-cyan-300/10 px-5 py-3 text-sm font-semibold text-cyan-100 hover:bg-cyan-300/20 disabled:opacity-60" disabled={isSubmitting} type="submit">Add all MCQs</button>
                  </Form>
                )}
              </Formik>
              <div className="mt-6 border-t border-white/10 pt-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div>
                    <h3 className="font-semibold text-white">Import from Word or PDF</h3>
                    <p className="mt-1 text-xs leading-5 text-slate-400">Use the labeled template so every question and answer is recognized correctly.</p>
                  </div>
                  <button className="shrink-0 rounded-xl border border-white/10 px-4 py-2 text-sm font-semibold text-slate-200 hover:border-cyan-300/40 hover:text-white" onClick={downloadImportTemplate} type="button">Download Word template</button>
                </div>
                <label className="mt-4 block cursor-pointer rounded-xl border border-dashed border-cyan-300/30 bg-cyan-300/[0.05] p-4 text-center text-sm font-semibold text-cyan-100 hover:bg-cyan-300/10">
                  {importing ? "Uploading and reading file..." : "Choose .docx or .pdf to upload and import MCQs"}
                  <input accept=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="sr-only" disabled={importing} onChange={importMcqs} type="file" />
                </label>
                {uploadedFileUrl ? <a className="mt-3 inline-block text-xs font-semibold text-cyan-200 underline decoration-cyan-300/40 underline-offset-4 hover:text-white" href={uploadedFileUrl} rel="noreferrer" target="_blank">Open uploaded source file</a> : null}
              </div>
              {notice ? <p className="mt-4 rounded-xl border border-cyan-300/20 bg-cyan-300/10 px-4 py-3 text-sm text-cyan-100">{notice}</p> : null}
              {assignedMcqs.length ? (
                <div className="mt-6 space-y-3 border-t border-white/10 pt-5">
                  <h3 className="font-semibold text-white">Questions in this {selectedAssessment.kind}</h3>
                  {assignedMcqs.map((mcq, index) => (
                    <div className="rounded-xl border border-white/10 bg-slate-950/20 p-4" key={mcq.id}>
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
                      <div className="flex items-start justify-between gap-4">
                        <p className="font-medium text-white">
                          {index + 1}. {mcq.question}{" "}
                          <span className="text-xs font-normal text-cyan-200">
                            ({mcq.marks ?? 1} {mcq.marks === 1 ? "mark" : "marks"})
                          </span>
                        </p>
                        <div className="flex shrink-0 gap-3">
                          <button
                            className="text-sm font-semibold text-cyan-200 hover:text-white"
                            onClick={() => editMcq(mcq)}
                            type="button"
                          >
                            Edit
                          </button>
                          <button
                            className="text-sm font-semibold text-red-300 hover:text-red-200"
                            onClick={() => deleteMcq(mcq.id)}
                            type="button"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                      <div className="mt-3 grid gap-2 text-xs text-slate-400 sm:grid-cols-2">
                        {mcq.options.map((option, optionIndex) => (
                          <span key={`${mcq.id}-${optionIndex}`}>
                            {optionLabels[optionIndex]}. {option}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </>
          ) : <p className="text-sm text-slate-400">Select a test or paper to begin adding MCQs.</p>}
        </div>
      </section>
    </div>
  );
}
