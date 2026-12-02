"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { ErrorMessage, Field, Form, Formik } from "formik";
import { Document, HeadingLevel, Packer, Paragraph } from "docx";
import mammoth from "mammoth";
import * as Yup from "yup";

import { uploadMcqFile } from "./actions";
import {
  deleteTeacherMcq,
  loadTeacherMcqs,
  saveTeacherMcqs,
} from "./db-actions";
import { loadTeacherAssessments } from "../tests/db-actions";
import {
  classesStorageKey,
  defaultClasses,
  defaultTeachers,
  normalizeTeachers,
  readStoredData,
  teachersStorageKey,
  type SchoolClass,
  type SchoolTeacher,
} from "@/lib/school-admin-data";
import {
  teacherAssessmentsStorageKey,
  teacherMcqsStorageKey,
  type TeacherAssessment,
  type TeacherMcq,
} from "@/lib/teacher-data";
import { textField } from "@/lib/validation";

const optionLabels = ["A", "B", "C", "D"];
const importFields = ["QUESTION", "OPTION A", "OPTION B", "OPTION C", "OPTION D"];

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
});

const bulkSchema = Yup.object({
  bulkText: Yup.string()
    .trim()
    .required("Paste at least one MCQ line.")
    .test(
      "rows",
      "Use one MCQ per line: Question | Option A | Option B | Option C | Option D",
      (value) => {
        const rows = (value ?? "")
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean);
        return (
          rows.length > 0 &&
          rows.every((row) => {
            const parts = row.split("|").map((part) => part.trim());
            return parts.length === 5 && parts.every(Boolean);
          })
        );
      },
    ),
});

type McqFormValues = {
  question: string;
  options: string[];
};

const emptyMcq: McqFormValues = { question: "", options: ["", "", "", ""] };

type ImportedMcq = {
  question: string;
  options: string[];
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

    const question = block.slice(0, optionMatches[0].index ?? 0).replace(/\s+/g, " ").trim();
    const options = optionMatches.slice(0, 4).map((match, optionIndex) => {
      const start = (match.index ?? 0) + match[0].length;
      const end = optionMatches[optionIndex + 1]?.index ?? block.length;
      return block.slice(start, end).replace(/\s+/g, " ").trim();
    });
    parsed.push({ question, options });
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
  const { data: session } = useSession();
  const [classes, setClasses] = useState<SchoolClass[]>(defaultClasses);
  const [teacher, setTeacher] = useState<SchoolTeacher | null>(null);
  const [assessments, setAssessments] = useState<TeacherAssessment[]>([]);
  const [mcqs, setMcqs] = useState<TeacherMcq[]>([]);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState("");
  const [mcqValues, setMcqValues] = useState<McqFormValues>(emptyMcq);
  const [editingMcqId, setEditingMcqId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [importing, setImporting] = useState(false);
  const [uploadedFileUrl, setUploadedFileUrl] = useState("");

  useEffect(() => {
    const storedTeachers = normalizeTeachers(readStoredData(teachersStorageKey, defaultTeachers));
    const currentTeacher = storedTeachers.find(
      (item) =>
        item.accountId === session?.user.id ||
        item.email.toLowerCase() === session?.user.email?.toLowerCase(),
    ) ?? null;
    const storedAssessments = readStoredData<TeacherAssessment[]>(teacherAssessmentsStorageKey, []);
    queueMicrotask(async () => {
      setClasses(readStoredData(classesStorageKey, defaultClasses));
      setTeacher(currentTeacher);
      setAssessments(storedAssessments);
      setSelectedAssessmentId(storedAssessments[0]?.id ?? "");
      const localMcqs = readStoredData<TeacherMcq[]>(teacherMcqsStorageKey, []);
      try {
        const [databaseResult, databaseAssessments] = await Promise.all([
          loadTeacherMcqs(),
          loadTeacherAssessments(),
        ]);
        if (databaseResult.error) {
          setMcqs(localMcqs);
          setNotice(databaseResult.error);
          return;
        }

        const databaseMcqIds = new Set(databaseResult.mcqs.map((mcq) => mcq.id));
        const mergedMcqs = [
          ...databaseResult.mcqs,
          ...localMcqs.filter((mcq) => !databaseMcqIds.has(mcq.id)),
        ];
        setMcqs(mergedMcqs);
        window.localStorage.setItem(
          teacherMcqsStorageKey,
          JSON.stringify(mergedMcqs),
        );
        if (databaseAssessments.error) {
          setNotice(databaseAssessments.error);
          return;
        }

        const ownedAssessmentIds = new Set(
          databaseAssessments.assessments.map((assessment) => assessment.id),
        );
        const legacyMcqs = localMcqs.filter(
          (mcq) =>
            ownedAssessmentIds.has(mcq.assessmentId) &&
            !databaseMcqIds.has(mcq.id),
        );
        if (legacyMcqs.length) {
          const syncResult = await saveTeacherMcqs({ mcqs: legacyMcqs });
          setNotice(
            syncResult.error ??
              `Synced ${legacyMcqs.length} saved question${legacyMcqs.length === 1 ? "" : "s"} to the database.`,
          );
        }
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not load or sync saved questions.");
      }
    });
  }, [session?.user.email, session?.user.id]);

  const teacherAssessments = useMemo(
    () =>
      assessments.filter(
        (assessment) =>
          !teacher ||
          (assessment.classId === teacher.classId && teacher.subjects.includes(assessment.subject)),
      ),
    [assessments, teacher],
  );
  const selectedAssessment = teacherAssessments.find((item) => item.id === selectedAssessmentId);
  const selectedClass = classes.find((item) => item.id === selectedAssessment?.classId);
  const assignedMcqs = mcqs.filter((item) => item.assessmentId === selectedAssessmentId);

  const saveMcq = (
    values: McqFormValues,
    helpers: { setStatus: (message: string) => void; setSubmitting: (value: boolean) => void },
  ) => {
    if (!selectedAssessment) {
      helpers.setStatus("Select a test or paper first.");
      helpers.setSubmitting(false);
      return;
    }

    const nextMcqs = editingMcqId
      ? mcqs.map((item) =>
          item.id === editingMcqId
            ? { ...item, question: values.question.trim(), options: values.options.map((option) => option.trim()) }
            : item,
        )
      : [
          ...mcqs,
          {
            id: `mcq-${crypto.randomUUID()}`,
            assessmentId: selectedAssessment.id,
            question: values.question.trim(),
            options: values.options.map((option) => option.trim()),
          },
        ];
    setMcqs(nextMcqs);
    window.localStorage.setItem(teacherMcqsStorageKey, JSON.stringify(nextMcqs));
    void saveTeacherMcqs({
      mcqs: nextMcqs.filter((mcq) => mcq.assessmentId === selectedAssessment.id),
    }).then((result) => {
      if (result.error) setNotice(result.error);
    });
    setMcqValues(emptyMcq);
    setEditingMcqId(null);
    setNotice(editingMcqId ? "MCQ updated." : "MCQ added to the selected test/paper.");
    helpers.setSubmitting(false);
  };

  const addBulkMcqs = (
    bulkText: string,
    helpers: { setStatus: (message: string) => void; setSubmitting: (value: boolean) => void; resetForm: () => void },
  ) => {
    if (!selectedAssessment) {
      helpers.setStatus("Select a test or paper first.");
      helpers.setSubmitting(false);
      return;
    }

    const rows = bulkText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const parsed = rows.map((row) => row.split("|").map((part) => part.trim()));
    const added = parsed.map(([prompt, ...rowOptions]) => ({
      id: `mcq-${crypto.randomUUID()}`,
      assessmentId: selectedAssessment.id,
      question: prompt,
      options: rowOptions,
    }));
    const nextMcqs = [...mcqs, ...added];
    setMcqs(nextMcqs);
    window.localStorage.setItem(teacherMcqsStorageKey, JSON.stringify(nextMcqs));
    void saveTeacherMcqs({ mcqs: added });
    helpers.resetForm();
    setNotice(`${added.length} MCQ${added.length === 1 ? "" : "s"} added.`);
    helpers.setSubmitting(false);
  };

  const editMcq = (mcq: TeacherMcq) => {
    setEditingMcqId(mcq.id);
    setMcqValues({
      question: mcq.question,
      options: [...mcq.options, "", "", "", ""].slice(0, 4),
    });
    setNotice("");
  };

  const deleteMcq = (mcqId: string) => {
    const nextMcqs = mcqs.filter((item) => item.id !== mcqId);
    setMcqs(nextMcqs);
    window.localStorage.setItem(teacherMcqsStorageKey, JSON.stringify(nextMcqs));
    void deleteTeacherMcq({ id: mcqId });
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
          ].map(([label, value]) => new Paragraph(`${label}: ${value}`)),
          new Paragraph(""),
          new Paragraph("Copy the block above for each additional MCQ. Save this Word file and upload it, or export it as a PDF before uploading. Add correct answers later from the Add answers page."),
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
      }));
      const nextMcqs = [...mcqs, ...added];
      setMcqs(nextMcqs);
      window.localStorage.setItem(teacherMcqsStorageKey, JSON.stringify(nextMcqs));
      void saveTeacherMcqs({ mcqs: added });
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
                  onClick={() => { setSelectedAssessmentId(assessment.id); setNotice(""); }}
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
              <p className="mt-1 text-sm text-slate-400">{selectedClass?.name} · {selectedAssessment.subject} · {assignedMcqs.length} MCQs</p>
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
                    <p className="mt-1 text-xs leading-5 text-slate-400">One per line: Question | Option A | Option B | Option C | Option D</p>
                    <Field as="textarea" className="mt-3 min-h-32 w-full rounded-xl border border-white/10 bg-slate-950/40 px-4 py-3 font-mono text-sm text-white outline-none focus:border-cyan-300/60" name="bulkText" placeholder={"What is 2 + 2? | 3 | 4 | 5 | 6\nCapital of France? | Rome | Paris | Berlin | Madrid"} />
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
                  {assignedMcqs.map((mcq, index) => <div className="rounded-xl border border-white/10 bg-slate-950/20 p-4" key={mcq.id}><div className="flex items-start justify-between gap-4"><p className="font-medium text-white">{index + 1}. {mcq.question}</p><div className="flex shrink-0 gap-3"><button className="text-sm font-semibold text-cyan-200 hover:text-white" onClick={() => editMcq(mcq)} type="button">Edit</button><button className="text-sm font-semibold text-red-300 hover:text-red-200" onClick={() => deleteMcq(mcq.id)} type="button">Delete</button></div></div><div className="mt-3 grid gap-2 text-xs text-slate-400 sm:grid-cols-2">{mcq.options.map((option, optionIndex) => <span key={`${mcq.id}-${optionIndex}`}>{optionLabels[optionIndex]}. {option}</span>)}</div></div>)}
                </div>
              ) : null}
            </>
          ) : <p className="text-sm text-slate-400">Select a test or paper to begin adding MCQs.</p>}
        </div>
      </section>
    </div>
  );
}
