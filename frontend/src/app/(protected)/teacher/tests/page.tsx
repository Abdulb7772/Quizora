"use client";

import { ErrorMessage, Field, Form, Formik } from "formik";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import * as Yup from "yup";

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
import {
  deleteTeacherAssessment,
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
  kind: Yup.string().oneOf(["test", "paper"]).required(),
  showAnswers: Yup.boolean(),
});

type AssessmentFormValues = {
  title: string;
  classId: string;
  subject: string;
  durationMinutes: string;
  kind: "test" | "paper";
  showAnswers: boolean;
};

const emptyAssessment: AssessmentFormValues = {
  title: "",
  classId: "",
  subject: "",
  durationMinutes: "45",
  kind: "test",
  showAnswers: false,
};

export default function TeacherTestsPage() {
  const { data: session } = useSession();
  const [classes, setClasses] = useState<SchoolClass[]>(defaultClasses);
  const [teacher, setTeacher] = useState<SchoolTeacher | null>(null);
  const [formValues, setFormValues] =
    useState<AssessmentFormValues>(emptyAssessment);
  const [notice, setNotice] = useState("");
  const [assessments, setAssessments] = useState<TeacherAssessment[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [savingAssessmentId, setSavingAssessmentId] = useState<string | null>(null);

  useEffect(() => {
    const storedTeachers = normalizeTeachers(readStoredData(teachersStorageKey, defaultTeachers));
    const currentTeacher = storedTeachers.find(
      (item) =>
        item.accountId === session?.user.id ||
        item.email.toLowerCase() === session?.user.email?.toLowerCase(),
    ) ?? null;
    const storedAssessments = readStoredData<TeacherAssessment[]>(
      teacherAssessmentsStorageKey,
      [],
    );
    queueMicrotask(async () => {
      setClasses(readStoredData(classesStorageKey, defaultClasses));
      setTeacher(currentTeacher);
      setFormValues((current) => ({
        ...current,
        classId: current.classId || currentTeacher?.classId || "",
        subject: current.subject || currentTeacher?.subjects[0] || "",
      }));
      try {
        const databaseResult = await loadTeacherAssessments();
        const databaseAssessmentIds = new Set(
          databaseResult.assessments.map((assessment) => assessment.id),
        );
        const legacyAssessments = storedAssessments.filter(
          (assessment) => !databaseAssessmentIds.has(assessment.id),
        );
        const mergedAssessments = databaseResult.error
          ? storedAssessments
          : [...databaseResult.assessments, ...legacyAssessments];
        setAssessments(mergedAssessments);

        if (databaseResult.error) {
          setNotice(databaseResult.error);
        } else {
          for (const assessment of legacyAssessments) {
            const result = await saveTeacherAssessment({
              ...assessment,
              durationMinutes: assessment.durationMinutes ?? 45,
              createdAt: assessment.createdAt || new Date().toISOString(),
            });
            if (result.error) {
              setNotice(`Could not sync ${assessment.title}: ${result.error}`);
              break;
            }
          }
          window.localStorage.setItem(
            teacherAssessmentsStorageKey,
            JSON.stringify(mergedAssessments),
          );
        }
      } catch (error) {
        setNotice(
          error instanceof Error
            ? `Could not load or sync assessments: ${error.message}`
            : "Could not load or sync assessments.",
        );
        setAssessments(storedAssessments);
      }
    });
  }, [session?.user.email, session?.user.id]);

  const assignedClass = classes.find((item) => item.id === formValues.classId);
  const teacherAssessments = assessments.filter(
    (assessment) =>
      !teacher ||
      (assessment.classId === teacher.classId && teacher.subjects.includes(assessment.subject)),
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
    });
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteAssessment = (assessment: TeacherAssessment) => {
    const nextAssessments = assessments.filter((item) => item.id !== assessment.id);
    const mcqs = readStoredData<TeacherMcq[]>(teacherMcqsStorageKey, []);
    setAssessments(nextAssessments);
    window.localStorage.setItem(teacherAssessmentsStorageKey, JSON.stringify(nextAssessments));
    const savedAssessment = editingId
      ? nextAssessments.find((assessment) => assessment.id === editingId)
      : nextAssessments[nextAssessments.length - 1];
    if (savedAssessment) {
      void saveTeacherAssessment(savedAssessment).then((result) => {
        if (result.error) setNotice(result.error);
      });
    }
    window.localStorage.setItem(
      teacherMcqsStorageKey,
      JSON.stringify(mcqs.filter((mcq) => mcq.assessmentId !== assessment.id)),
    );
    void deleteTeacherAssessment({ id: assessment.id });
    if (editingId === assessment.id) {
      setEditingId(null);
      setFormValues((current) => ({ ...current, title: "" }));
    }
    setNotice(`${assessment.kind === "test" ? "Test" : "Paper"} deleted.`);
  };

  const toggleActive = async (assessment: TeacherAssessment) => {
    const updatedAssessment = {
      ...assessment,
      durationMinutes: assessment.durationMinutes ?? 45,
      createdAt: assessment.createdAt || new Date().toISOString(),
      active: !assessment.active,
    };
    setSavingAssessmentId(assessment.id);
    try {
      const result = await saveTeacherAssessment(updatedAssessment);
      if (result.error) {
        setNotice(`Could not update ${assessment.title}: ${result.error}`);
        return;
      }

      const nextAssessments = assessments.map((item) =>
        item.id === assessment.id ? updatedAssessment : item,
      );
      setAssessments(nextAssessments);
      window.localStorage.setItem(
        teacherAssessmentsStorageKey,
        JSON.stringify(nextAssessments),
      );
      setNotice(
        `${assessment.title} is now ${updatedAssessment.active ? "active" : "inactive"} for students.`,
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? `Could not update ${assessment.title}: ${error.message}`
          : `Could not update ${assessment.title}.`,
      );
    } finally {
      setSavingAssessmentId(null);
    }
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

          if (
            !teacher ||
            values.classId !== teacher.classId ||
            !teacher.subjects.includes(values.subject)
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
          window.localStorage.setItem(teacherAssessmentsStorageKey, JSON.stringify(nextAssessments));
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
                  {teacher && assignedClass ? <option className="bg-slate-900" value={assignedClass.id}>{assignedClass.name} — Section {assignedClass.section}</option> : null}
                </Field>
                <ErrorMessage name="classId">
                  {(message) => <span className="mt-1 block text-xs text-rose-300" role="alert">{message}</span>}
                </ErrorMessage>
              </label>
              <label className="text-sm font-medium text-slate-200">
                Assigned subject
                <Field as="select" className={fieldClass} name="subject">
                  <option className="bg-slate-900" value="">Select subject</option>
                  {teacher?.classId === values.classId ? teacher.subjects.map((item) => <option className="bg-slate-900" key={item} value={item}>{item}</option>) : null}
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
                      <p className="mt-2 text-sm text-slate-400">{assessmentClass?.name ?? "Assigned class"} · {assessment.subject} · Answers {assessment.showAnswers ? "shown" : "hidden"}</p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        className={`rounded-lg border px-3 py-2 text-sm font-semibold ${assessment.active ? "border-emerald-300/40 bg-emerald-300/10 text-emerald-200" : "border-cyan-300/30 bg-cyan-300/10 text-cyan-100"}`}
                        disabled={savingAssessmentId === assessment.id}
                        onClick={() => toggleActive(assessment)}
                        type="button"
                      >
                        {savingAssessmentId === assessment.id ? "Saving..." : assessment.active ? "Deactivate" : "Activate"}
                      </button>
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
