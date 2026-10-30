"use client";

import { useState } from "react";

import {
  classesStorageKey,
  defaultClasses,
  readStoredData,
  studentsStorageKey,
  type SchoolClass,
  type SchoolStudent,
} from "@/lib/school-admin-data";

type TestQuestion = {
  id: string;
  question: string;
  options: string[];
  answer: string;
};

type SchoolTest = {
  id: string;
  title: string;
  subject: string;
  date: string;
  duration: string;
  questions: TestQuestion[];
};

const testsByClass: Record<string, SchoolTest[]> = {
  "class-9-a": [
    {
      id: "class-9-maths-midterm",
      title: "Mathematics Midterm",
      subject: "Mathematics",
      date: "18 Oct 2026",
      duration: "45 min",
      questions: [
        {
          id: "q1",
          question: "What is the value of 3² + 4²?",
          options: ["12", "25", "49", "7"],
          answer: "25",
        },
        {
          id: "q2",
          question: "Which number is a prime number?",
          options: ["21", "27", "29", "33"],
          answer: "29",
        },
        {
          id: "q3",
          question: "What is the perimeter of a square with side 6 cm?",
          options: ["12 cm", "18 cm", "24 cm", "36 cm"],
          answer: "24 cm",
        },
      ],
    },
    {
      id: "class-9-science-unit-1",
      title: "Science Unit 1",
      subject: "Science",
      date: "12 Oct 2026",
      duration: "30 min",
      questions: [
        {
          id: "q1",
          question: "What is the basic unit of life?",
          options: ["Atom", "Cell", "Tissue", "Organ"],
          answer: "Cell",
        },
        {
          id: "q2",
          question: "Which gas do plants absorb during photosynthesis?",
          options: ["Oxygen", "Nitrogen", "Carbon dioxide", "Hydrogen"],
          answer: "Carbon dioxide",
        },
      ],
    },
  ],
  "class-10-a": [
    {
      id: "class-10-physics-midterm",
      title: "Physics Midterm",
      subject: "Physics",
      date: "20 Oct 2026",
      duration: "45 min",
      questions: [
        {
          id: "q1",
          question: "What is the SI unit of force?",
          options: ["Joule", "Newton", "Watt", "Pascal"],
          answer: "Newton",
        },
        {
          id: "q2",
          question: "Which quantity has both magnitude and direction?",
          options: ["Mass", "Speed", "Distance", "Velocity"],
          answer: "Velocity",
        },
        {
          id: "q3",
          question: "What does a straight line on a distance-time graph indicate?",
          options: ["Rest", "Uniform speed", "Acceleration", "Falling"],
          answer: "Uniform speed",
        },
      ],
    },
  ],
};

function classLabel(classGroup: SchoolClass) {
  return `${classGroup.name} — Section ${classGroup.section}`;
}

function scoreFor(studentIndex: number, questionCount: number) {
  return Math.min(questionCount, Math.max(0, questionCount - ((studentIndex + 1) % 3)));
}

function testStudents(test: SchoolTest, students: SchoolStudent[], classId: string) {
  return students
    .filter((student) => student.classId === classId)
    .map((student, index) => {
      const score = scoreFor(index, test.questions.length);
      return {
        ...student,
        score,
        percentage: Math.round((score / test.questions.length) * 100),
      };
    });
}

export default function TestsPage() {
  const [classes] = useState<SchoolClass[]>(() =>
    readStoredData(classesStorageKey, defaultClasses),
  );
  const [students] = useState<SchoolStudent[]>(() =>
    readStoredData(studentsStorageKey, []),
  );
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [selectedTestId, setSelectedTestId] = useState<string | null>(null);

  const selectedClass = classes.find((classGroup) => classGroup.id === selectedClassId);
  const selectedTest = selectedClassId && selectedTestId
    ? testsByClass[selectedClassId]?.find((test) => test.id === selectedTestId)
    : undefined;

  const goToClasses = () => {
    setSelectedClassId(null);
    setSelectedTestId(null);
  };

  const goToTests = () => setSelectedTestId(null);

  if (selectedClass && selectedTest) {
    const scores = testStudents(selectedTest, students, selectedClass.id);
    const average = scores.length
      ? Math.round(scores.reduce((sum, student) => sum + student.percentage, 0) / scores.length)
      : 0;

    return (
      <div>
        <button
          className="mb-6 text-sm font-semibold text-cyan-200 hover:text-white"
          onClick={goToTests}
          type="button"
        >
          ← Back to {selectedClass.name} tests
        </button>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">
              {classLabel(selectedClass)}
            </p>
            <h1 className="mt-2 text-3xl font-semibold text-white">{selectedTest.title}</h1>
            <p className="mt-2 text-slate-400">
              {selectedTest.subject} · {selectedTest.date} · {selectedTest.duration}
            </p>
          </div>
          <div className="rounded-xl border border-cyan-300/20 bg-cyan-300/10 px-4 py-3 text-right">
            <p className="text-xs uppercase tracking-wider text-cyan-200/70">Class average</p>
            <p className="mt-1 text-2xl font-bold text-white">{average}%</p>
          </div>
        </div>

        <section className="mt-8" aria-labelledby="student-scores-heading">
          <div className="mb-4 flex items-baseline justify-between gap-4">
            <h2 className="text-xl font-semibold text-white" id="student-scores-heading">
              Student scores
            </h2>
            <span className="text-sm text-slate-400">{scores.length} students</span>
          </div>
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.05] shadow-xl shadow-slate-950/10 backdrop-blur-md">
            {scores.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="border-b border-white/10 bg-slate-950/30 text-xs uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-4 font-medium">Student</th>
                      <th className="px-5 py-4 font-medium">Roll number</th>
                      <th className="px-5 py-4 font-medium">Score</th>
                      <th className="px-5 py-4 text-right font-medium">Percentage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {scores.map((student) => (
                      <tr className="text-slate-300" key={student.id}>
                        <td className="px-5 py-4 font-semibold text-white">{student.name}</td>
                        <td className="px-5 py-4">{student.rollNumber}</td>
                        <td className="px-5 py-4">{student.score} / {selectedTest.questions.length}</td>
                        <td className="px-5 py-4 text-right font-bold text-cyan-200">{student.percentage}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="p-8 text-center text-sm text-slate-400">
                No students are assigned to this class yet.
              </p>
            )}
          </div>
        </section>

        <section className="mt-8" aria-labelledby="test-paper-heading">
          <div className="mb-4">
            <h2 className="text-xl font-semibold text-white" id="test-paper-heading">Full test</h2>
            <p className="mt-1 text-sm text-slate-400">
              Questions and answer options included in this test.
            </p>
          </div>
          <div className="space-y-4">
            {selectedTest.questions.map((question, index) => (
              <article
                className="rounded-2xl border border-white/10 bg-white/[0.05] p-5 backdrop-blur-md"
                key={question.id}
              >
                <div className="flex gap-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cyan-300/10 text-sm font-bold text-cyan-200">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-white">{question.question}</h3>
                    <div className="mt-4 grid gap-2 sm:grid-cols-2">
                      {question.options.map((option) => (
                        <div
                          className={`rounded-lg border px-3 py-2 text-sm ${
                            option === question.answer
                              ? "border-emerald-300/30 bg-emerald-300/10 text-emerald-200"
                              : "border-white/10 bg-slate-950/20 text-slate-400"
                          }`}
                          key={option}
                        >
                          {option}
                          {option === question.answer ? " · Correct answer" : ""}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    );
  }

  if (selectedClass) {
    const classTests = testsByClass[selectedClass.id] ?? [];
    return (
      <div>
        <button
          className="mb-6 text-sm font-semibold text-cyan-200 hover:text-white"
          onClick={goToClasses}
          type="button"
        >
          ← Back to classes
        </button>
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">Examinations</p>
          <h1 className="mt-2 text-3xl font-semibold text-white">{classLabel(selectedClass)}</h1>
          <p className="mt-2 text-slate-400">Tests and average scores for this class.</p>
        </div>

        {classTests.length ? (
          <div className="mt-8 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.05] shadow-xl shadow-slate-950/10 backdrop-blur-md">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="border-b border-white/10 bg-slate-950/30 text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-4 font-medium">Test</th>
                    <th className="px-5 py-4 font-medium">Subject</th>
                    <th className="px-5 py-4 font-medium">Date</th>
                    <th className="px-5 py-4 font-medium">Students</th>
                    <th className="px-5 py-4 text-right font-medium">Average</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {classTests.map((test) => {
                    const scores = testStudents(test, students, selectedClass.id);
                    const average = scores.length
                      ? Math.round(scores.reduce((sum, student) => sum + student.percentage, 0) / scores.length)
                      : 0;
                    return (
                      <tr
                        className="cursor-pointer text-slate-300 transition hover:bg-cyan-300/[0.06]"
                        key={test.id}
                        onClick={() => setSelectedTestId(test.id)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") setSelectedTestId(test.id);
                        }}
                        role="button"
                        tabIndex={0}
                      >
                        <td className="px-5 py-4 font-semibold text-white">{test.title}</td>
                        <td className="px-5 py-4">{test.subject}</td>
                        <td className="px-5 py-4">{test.date}</td>
                        <td className="px-5 py-4">{scores.length}</td>
                        <td className="px-5 py-4 text-right font-bold text-cyan-200">{average}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="mt-8 rounded-2xl border border-dashed border-white/15 bg-white/[0.04] p-12 text-center">
            <h2 className="font-semibold text-white">No tests for this class</h2>
            <p className="mt-2 text-sm text-slate-400">Tests assigned to this class will appear here.</p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">Examinations</p>
        <h1 className="mt-2 text-3xl font-semibold text-white">View tests</h1>
        <p className="mt-2 text-slate-400">Select a class to review its tests and student performance.</p>
      </div>
      <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {classes.map((classGroup) => {
          const testCount = testsByClass[classGroup.id]?.length ?? 0;
          return (
            <button
              className="group rounded-2xl border border-white/10 bg-white/[0.05] p-5 text-left shadow-xl shadow-slate-950/10 transition hover:-translate-y-1 hover:border-cyan-300/40 hover:bg-cyan-300/[0.08]"
              key={classGroup.id}
              onClick={() => setSelectedClassId(classGroup.id)}
              type="button"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">
                    Section {classGroup.section}
                  </p>
                  <h2 className="mt-2 text-xl font-semibold text-white">{classGroup.name}</h2>
                </div>
                <span className="rounded-full bg-cyan-300/10 px-2.5 py-1 text-xs font-semibold text-cyan-200">
                  {testCount} {testCount === 1 ? "test" : "tests"}
                </span>
              </div>
              <p className="mt-5 text-sm text-slate-400">{classGroup.subjects.join(" · ")}</p>
              <p className="mt-4 text-sm font-semibold text-cyan-200 transition group-hover:text-white">
                View class tests →
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
