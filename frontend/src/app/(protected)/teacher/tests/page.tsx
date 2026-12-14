"use client";

import Link from "next/link";
import { ErrorMessage, Field, Form, Formik } from "formik";
import { useEffect, useState } from "react";
import * as Yup from "yup";

import type { SchoolClass, SchoolTeacher } from "@/lib/school-admin-data";
import {
  type TeacherAssessment,
} from "@/lib/teacher-data";
import { textField } from "@/lib/validation";
import {
  deleteTeacherAssessment,
  loadTeacherAssignmentContext,
  loadTeacherAssessments,
  saveTeacherAssessment,
} from "./db-actions";

const fieldClass =
  "mt-2 h-11 w-full rounded-xl border border-white/10 bg-slate-950/40 px-4 text-white outline-none focus:border-cyan-300/60";

const assessmentSchema = Yup.object({
  title: textField("Test/paper name", 120, 2),
  classId: Yup.string().trim().required("Choose your assigned class."),
  subject: Yup.string().trim().required("Choose your assigned subject."),
  durationMinutes: Yup.number()
    .typeError("Enter the duration in minutes.")
    .integer("Use a whole number of minutes.")
    .min(1, "Duration must be at least 1 minute.")
    .max(180, "Duration must be 180 minutes or less.")
    .required("Duration is required."),
  marksPerQuestion: Yup.number()
    .typeError("Enter marks per question.")
    .min(0.01, "Marks must be greater than zero.")
    .max(1000, "Marks cannot exceed 1000.")
    .test(
      "decimal-places",
      "Marks can have up to two decimal places.",
      (value) =>
        value === undefined ||
        Math.abs(value * 100 - Math.round(value * 100)) < 1e-8,
    )
    .required("Marks per question are required."),
  subjectiveMaximumMarks: Yup.number()
    .typeError("Enter the maximum subjective marks.")
    .min(0, "Subjective marks cannot be negative.")
    .max(10000, "Subjective marks cannot exceed 10000.")
    .test(
      "decimal-places",
      "Marks can have up to two decimal places.",
      (value) =>
        value === undefined ||
        Math.abs(value * 100 - Math.round(value * 100)) < 1e-8,
    )
    .required("Enter the maximum subjective marks (use 0 if there are none)."),
  kind: Yup.string().oneOf(["test", "paper"]).required(),
  showAnswers: Yup.boolean(),
});

type AssessmentFormValues = {
  title: string;
  classId: string;
  subject: string;
  durationMinutes: string;
  marksPerQuestion: string;
  subjectiveMaximumMarks: string;
  kind: "test" | "paper";
  showAnswers: boolean;
};

const emptyAssessment: AssessmentFormValues = {
  title: "",
  classId: "",
  subject: "",
  durationMinutes: "45",
  marksPerQuestion: "1",
  subjectiveMaximumMarks: "0",
  kind: "test",
  showAnswers: false,
};

export default function TeacherTestsPage() {
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [teacher, setTeacher] = useState<SchoolTeacher | null>(null);
  const [formValues, setFormValues] =
    useState<AssessmentFormValues>(emptyAssessment);
  const [notice, setNotice] = useState("");
  const [assessments, setAssessments] = useState<TeacherAssessment[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([loadTeacherAssignmentContext(), loadTeacherAssessments()])
      .then(([contextResult, assessmentResult]) => {
        if (!active) return;
        if (contextResult.error || assessmentResult.error) {
          setNotice(contextResult.error ?? assessmentResult.error ?? "Could not load teacher data.");
          return;
        }
        setTeacher(contextResult.teacher);
        setClasses(contextResult.classes);
        setAssessments(assessmentResult.assessments);
        setFormValues((current) => ({
          ...current,
          classId: contextResult.teacher?.classId ?? "",
          subject: contextResult.teacher?.subjects[0] ?? "",
        }));
      })
      .catch((error: unknown) => {
        console.error("Teacher assessment data could not be loaded:", error);
        if (active) setNotice("Could not load teacher assessment data.");
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedClassAssignment = teacher?.classAssignments?.find(
    (assignment) => assignment.classId === formValues.classId,
  );
  const teacherAssessments = assessments.filter(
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
  );

  const editAssessment = (assessment: TeacherAssessment) => {
    setEditingId(assessment.id);
    setFormValues({
      title: assessment.title,
      classId: assessment.classId,
      subject: assessment.subject,
      kind: assessment.kind,
      showAnswers: assessment.showAnswers,
      durationMinutes: String(assessment.durationMinutes ?? 45),
      marksPerQuestion: String(assessment.marksPerQuestion ?? 1),
      subjectiveMaximumMarks: String(assessment.subjectiveMaximumMarks ?? 0),
    });
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteAssessment = async (assessment: TeacherAssessment) => {
    const result = await deleteTeacherAssessment({ id: assessment.id });
    if (result.error) {
      setNotice(result.error);
      return;
    }
    const nextAssessments = assessments.filter((item) => item.id !== assessment.id);
    setAssessments(nextAssessments);
    if (editingId === assessment.id) {
      setEditingId(null);
      setFormValues((current) => ({ ...current, title: "" }));
    }
    setNotice(`${assessment.kind === "test" ? "Test" : "Paper"} deleted.`);
  };

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">Assessments</p>
      <h1 className="mt-2 text-3xl font-semibold text-white">Add Tests/Papers</h1>
      <p className="mt-2 text-slate-400">Create a test or paper using only your assigned class and subject.</p>
      <Formik<AssessmentFormValues>
        initialValues={formValues}
        validationSchema={assessmentSchema}
        enableReinitialize
        onSubmit={async (values, { setStatus, setSubmitting }) => {
          const cleanTitle = values.title.trim();
          const durationMinutes = Number(values.durationMinutes);
          const marksPerQuestion = Number(values.marksPerQuestion);
          const subjectiveMaximumMarks = Number(values.subjectiveMaximumMarks);

          if (
            !teacher ||
            !teacher.classAssignments?.some(
              (assignment) =>
                assignment.classId === values.classId &&
                assignment.subjects.includes(values.subject),
            )
          ) {
            setStatus("Choose your assigned class and one of its subjects.");
            setSubmitting(false);
            return;
          }

          const nextAssessments = editingId
            ? assessments.map((assessment) =>
                assessment.id === editingId
                  ? {
                      ...assessment,
                      title: cleanTitle,
                      classId: values.classId,
                      subject: values.subject,
                      kind: values.kind,
                      showAnswers: values.showAnswers,
                      durationMinutes,
                      marksPerQuestion,
                      subjectiveMaximumMarks,
                    }
                  : assessment,
              )
            : [
                ...assessments,
                {
                  id: `assessment-${crypto.randomUUID()}`,
                  title: cleanTitle,
                  classId: values.classId,
                  subject: values.subject,
                  kind: values.kind,
                  showAnswers: values.showAnswers,
                  durationMinutes,
                  marksPerQuestion,
                  subjectiveMaximumMarks,
                  createdAt: new Date().toISOString(),
                },
              ];
          const savedAssessment = editingId
            ? nextAssessments.find((assessment) => assessment.id === editingId)
            : nextAssessments[nextAssessments.length - 1];
          if (!savedAssessment) {
            setStatus("The assessment could not be prepared for saving.");
            setSubmitting(false);
            return;
          }

          try {
            const result = await saveTeacherAssessment({
              ...savedAssessment,
              durationMinutes: savedAssessment.durationMinutes ?? durationMinutes,
              marksPerQuestion: savedAssessment.marksPerQuestion ?? marksPerQuestion,
              subjectiveMaximumMarks:
                savedAssessment.subjectiveMaximumMarks ?? subjectiveMaximumMarks,
              createdAt: savedAssessment.createdAt || new Date().toISOString(),
            });
            if (result.error) {
              setStatus(`Could not save the assessment: ${result.error}`);
              setSubmitting(false);
              return;
            }
          } catch (error) {
            setStatus(
              error instanceof Error
                ? `Could not save the assessment: ${error.message}`
                : "Could not save the assessment.",
            );
            setSubmitting(false);
            return;
          }

          setAssessments(nextAssessments);
          setFormValues({ ...values, title: "" });
          setEditingId(null);
          setNotice(`${editingId ? "Assessment updated" : `${values.kind === "test" ? "Test" : "Paper"} saved`}.`);
        }}
      >
        {({ isSubmitting, resetForm, setFieldValue, status, values }) => (
          <Form className="mt-8 max-w-3xl rounded-2xl border border-white/10 bg-white/[0.06] p-6" noValidate>
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-white">{editingId ? "Edit test or paper" : "Create test or paper"}</h2>
              {editingId ? <button className="text-sm font-semibold text-slate-400 hover:text-white" onClick={() => { setEditingId(null); resetForm({ values: { ...values, title: "" } }); }} type="button">Cancel edit</button> : null}
            </div>
            <div className="grid gap-5 md:grid-cols-3">
              <label className="text-sm font-medium text-slate-200">
                Test/paper name
                <Field className={fieldClass} name="title" placeholder="Enter a name" />
                <ErrorMessage name="title">
                  {(message) => <span className="mt-1 block text-xs text-rose-300" role="alert">{message}</span>}
                </ErrorMessage>
              </label>
              <label className="text-sm font-medium text-slate-200">
                Assigned class
                <Field
                  as="select"
                  className={fieldClass}
                  name="classId"
                  onChange={(event: React.ChangeEvent<HTMLSelectElement>) => {
                    setFieldValue("classId", event.target.value);
                    setFieldValue("subject", "");
                  }}
                >
                  <option className="bg-slate-900" value="">Select class</option>
                  {classes.map((classGroup) => (
                    <option className="bg-slate-900" key={classGroup.id} value={classGroup.id}>
                      {classGroup.name} — Section {classGroup.section}
                    </option>
                  ))}
                </Field>
                <ErrorMessage name="classId">
                  {(message) => <span className="mt-1 block text-xs text-rose-300" role="alert">{message}</span>}
                </ErrorMessage>
              </label>
              <label className="text-sm font-medium text-slate-200">
                Assigned subject
                <Field as="select" className={fieldClass} name="subject">
                  <option className="bg-slate-900" value="">Select subject</option>
                  {selectedClassAssignment?.subjects.map((item) => <option className="bg-slate-900" key={item} value={item}>{item}</option>)}
                </Field>
                <ErrorMessage name="subject">
                  {(message) => <span className="mt-1 block text-xs text-rose-300" role="alert">{message}</span>}
                </ErrorMessage>
              </label>
              <label className="text-sm font-medium text-slate-200">
                Duration (minutes)
                <Field className={fieldClass} max="180" min="1" name="durationMinutes" type="number" />
                <ErrorMessage name="durationMinutes">
                  {(message) => <span className="mt-1 block text-xs text-rose-300" role="alert">{message}</span>}
                </ErrorMessage>
              </label>
              <label className="text-sm font-medium text-slate-200">
                Marks per MCQ
                <Field className={fieldClass} max="1000" min="0.01" name="marksPerQuestion" step="0.01" type="number" />
                <ErrorMessage name="marksPerQuestion">
                  {(message) => <span className="mt-1 block text-xs text-rose-300" role="alert">{message}</span>}
                </ErrorMessage>
              </label>
              <label className="text-sm font-medium text-slate-200">
                Maximum subjective marks
                <Field className={fieldClass} max="10000" min="0" name="subjectiveMaximumMarks" step="0.01" type="number" />
                <ErrorMessage name="subjectiveMaximumMarks">
                  {(message) => <span className="mt-1 block text-xs text-rose-300" role="alert">{message}</span>}
                </ErrorMessage>
              </label>
            </div>
            <div className="mt-6"><p className="text-sm font-medium text-slate-200">Type</p><div className="mt-2 grid grid-cols-2 gap-3"><button className={`rounded-xl border px-4 py-3 text-sm font-semibold ${values.kind === "test" ? "border-cyan-300 bg-cyan-300/15 text-cyan-100" : "border-white/10 text-slate-400"}`} onClick={() => setFieldValue("kind", "test")} type="button">Test</button><button className={`rounded-xl border px-4 py-3 text-sm font-semibold ${values.kind === "paper" ? "border-cyan-300 bg-cyan-300/15 text-cyan-100" : "border-white/10 text-slate-400"}`} onClick={() => setFieldValue("kind", "paper")} type="button">Paper</button></div></div>
            <label className="mt-5 flex items-center gap-3 text-sm text-slate-200"><Field className="h-4 w-4 accent-cyan-300" name="showAnswers" type="checkbox" /> Show answers after students submit</label>
            <button className="mt-6 rounded-xl bg-cyan-300 px-5 py-3 text-sm font-semibold text-slate-950 disabled:opacity-50" disabled={!teacher || isSubmitting} type="submit">{editingId ? "Update" : "Save"} {values.kind}</button>
            {status ? <p className="mt-4 rounded-xl border border-rose-300/20 bg-rose-300/10 px-4 py-3 text-sm text-rose-100" role="alert">{status}</p> : null}
            {notice ? <p className={`mt-4 rounded-xl border px-4 py-3 text-sm ${notice.startsWith("Could not") ? "border-red-300/20 bg-red-300/10 text-red-200" : "border-cyan-300/20 bg-cyan-300/10 text-cyan-100"}`}>{notice}</p> : null}
          </Form>
        )}
      </Formik>

      <section className="mt-8 max-w-5xl" aria-labelledby="created-assessments-heading">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-white" id="created-assessments-heading">Added tests and papers</h2>
            <p className="mt-1 text-sm text-slate-400">Manage the assessments you have created.</p>
          </div>
          <span className="text-sm text-slate-400">{teacherAssessments.length} total</span>
        </div>
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.05]">
          {teacherAssessments.length ? (
            <div className="divide-y divide-white/10">
              {teacherAssessments.map((assessment) => {
                const assessmentClass = classes.find((item) => item.id === assessment.classId);
                return (
                  <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between" key={assessment.id}>
                    <div>
                      <div className="flex items-center gap-3">
                        <span className="rounded-full bg-cyan-300/10 px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-cyan-200">{assessment.kind}</span>
                        <h3 className="font-semibold text-white">{assessment.title}</h3>
                      </div>
                      <p className="mt-2 text-sm text-slate-400">{assessmentClass?.name ?? "Assigned class"} · {assessment.subject} · {assessment.marksPerQuestion ?? 1} marks per MCQ · {assessment.subjectiveMaximumMarks ?? 0} subjective marks · Answers {assessment.showAnswers ? "shown" : "hidden"}</p>
                      <p className="mt-1 text-xs text-slate-500">{assessment.attemptCount ?? 0} student attempts recorded</p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Link
                        className="rounded-lg border border-cyan-300/30 bg-cyan-300/10 px-3 py-2 text-sm font-semibold text-cyan-100 hover:border-cyan-300/60"
                        href={`/teacher/scores?assessmentId=${encodeURIComponent(assessment.id)}`}
                      >
                        Student scores
                      </Link>
                      <button className="rounded-lg border border-white/10 px-3 py-2 text-sm font-semibold text-slate-200 hover:border-cyan-300/40 hover:text-white" onClick={() => editAssessment(assessment)} type="button">Edit</button>
                      <button className="rounded-lg border border-rose-300/20 px-3 py-2 text-sm font-semibold text-rose-200 hover:border-rose-300/50" onClick={() => deleteAssessment(assessment)} type="button">Delete</button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="p-8 text-center text-sm text-slate-400">No tests or papers added yet.</p>
          )}
        </div>
      </section>
    </div>
  );
}
