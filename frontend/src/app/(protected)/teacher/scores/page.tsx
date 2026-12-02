"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";

import {
  classesStorageKey,
  defaultClasses,
  defaultTeachers,
  normalizeTeachers,
  readStoredData,
  studentsStorageKey,
  teachersStorageKey,
  type SchoolClass,
  type SchoolStudent,
  type SchoolTeacher,
} from "@/lib/school-admin-data";

const scoreTests = [
  { id: "maths-midterm-9", title: "Mathematics Midterm", subject: "Mathematics", classId: "class-9-a", questions: 30 },
  { id: "science-unit-9", title: "Science Unit 1", subject: "Science", classId: "class-9-a", questions: 20 },
  { id: "physics-midterm-10", title: "Physics Midterm", subject: "Physics", classId: "class-10-a", questions: 25 },
  { id: "english-comprehension-10", title: "English Comprehension", subject: "English", classId: "class-10-a", questions: 25 },
];

function scoreFor(index: number, total: number) {
  return Math.min(total, Math.max(0, total - ((index + 1) % 3)));
}

export default function TeacherScoresPage() {
  const { data: session } = useSession();
  const [classes, setClasses] = useState<SchoolClass[]>(defaultClasses);
  const [students, setStudents] = useState<SchoolStudent[]>([]);
  const [teacher, setTeacher] = useState<SchoolTeacher | null>(null);
  const [classId, setClassId] = useState("");
  const [subject, setSubject] = useState("");
  const [testId, setTestId] = useState("");

  useEffect(() => {
    const storedClasses = readStoredData(classesStorageKey, defaultClasses);
    const storedTeachers = normalizeTeachers(readStoredData(teachersStorageKey, defaultTeachers));
    const currentTeacher = storedTeachers.find(
      (item) =>
        (session?.user.id && item.accountId === session.user.id) ||
        item.email.toLowerCase() === session?.user.email?.toLowerCase(),
    ) ?? null;
    queueMicrotask(() => {
      setClasses(storedClasses);
      setStudents(readStoredData<SchoolStudent[]>(studentsStorageKey, []));
      setTeacher(currentTeacher);
      setClassId(currentTeacher?.classId ?? "");
      setSubject(currentTeacher?.subjects[0] ?? "");
    });
  }, [session?.user.email, session?.user.id]);

  const assignedSubjects = teacher?.classId === classId ? teacher.subjects : [];
  const availableTests = scoreTests.filter(
    (test) =>
      test.classId === classId &&
      assignedSubjects.includes(test.subject) &&
      (!subject || test.subject === subject),
  );
  const selectedTest = availableTests.find((test) => test.id === testId) ?? availableTests[0];
  const scores = (() => {
    if (!selectedTest) return [];
    return students
      .filter((student) => student.classId === classId)
      .map((student, index) => {
        const score = scoreFor(index, selectedTest.questions);
        return { ...student, score, percentage: Math.round((score / selectedTest.questions) * 100) };
      });
  })();

  const selectedClass = classes.find((item) => item.id === classId);

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">Assessment results</p>
      <h1 className="mt-2 text-3xl font-semibold text-white">Student scores</h1>
      <p className="mt-2 text-slate-400">View scores only for your assigned class subjects.</p>
      {!teacher ? <p className="mt-6 rounded-xl border border-amber-300/20 bg-amber-300/10 p-4 text-sm text-amber-100">No teacher assignment was found for this account.</p> : null}
      <div className="mt-8 grid gap-4 rounded-2xl border border-white/10 bg-white/[0.06] p-5 md:grid-cols-3">
        <label className="text-sm font-medium text-slate-200">Class<select className="mt-2 h-11 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 text-white" onChange={(event) => { setClassId(event.target.value); setSubject(""); setTestId(""); }} value={classId}><option value="">Select class</option>{teacher ? classes.filter((item) => item.id === teacher.classId).map((item) => <option key={item.id} value={item.id}>{item.name} — Section {item.section}</option>) : null}</select></label>
        <label className="text-sm font-medium text-slate-200">Assigned subject<select className="mt-2 h-11 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 text-white" onChange={(event) => { setSubject(event.target.value); setTestId(""); }} value={subject}><option value="">Select subject</option>{assignedSubjects.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        <label className="text-sm font-medium text-slate-200">Test<select className="mt-2 h-11 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 text-white" onChange={(event) => setTestId(event.target.value)} value={testId}><option value="">Select test</option>{availableTests.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
      </div>
      {selectedTest && subject ? (
        <section className="mt-8 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.06]">
          <div className="border-b border-white/10 p-5"><h2 className="text-lg font-semibold text-white">{selectedTest.title}</h2><p className="mt-1 text-sm text-slate-400">{selectedClass?.name} — {subject} · {scores.length} students</p></div>
          {scores.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-950/30 text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-4">Student</th><th className="px-5 py-4">Roll number</th><th className="px-5 py-4">Score</th><th className="px-5 py-4 text-right">Percentage</th></tr></thead><tbody className="divide-y divide-white/10">{scores.map((student) => <tr key={student.id}><td className="px-5 py-4 font-semibold text-white">{student.name}</td><td className="px-5 py-4 text-slate-300">{student.rollNumber}</td><td className="px-5 py-4 text-slate-300">{student.score} / {selectedTest.questions}</td><td className="px-5 py-4 text-right font-bold text-cyan-200">{student.percentage}%</td></tr>)}</tbody></table></div> : <p className="p-8 text-sm text-slate-400">No students are assigned to this class yet.</p>}
        </section>
      ) : <p className="mt-8 rounded-2xl border border-dashed border-white/15 p-10 text-center text-sm text-slate-400">Select your assigned class, subject, and test to view scores.</p>}
    </div>
  );
}
