"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

import {
  classesStorageKey,
  datesheetsStorageKey,
  defaultClasses,
  readStoredData,
  type DatesheetEntry,
  type SchoolClass,
  type SchoolTerm,
  studentsStorageKey,
  type SchoolStudent,
  termsStorageKey,
} from "@/lib/school-admin-data";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00`));
}

function formatDay(value: string) {
  return new Intl.DateTimeFormat("en", {
    weekday: "long",
  }).format(new Date(`${value}T00:00:00`));
}

export default function DatesheetPage() {
  const [classes, setClasses] = useState<SchoolClass[]>(defaultClasses);
  const [entries, setEntries] = useState<DatesheetEntry[]>([]);
  const [terms, setTerms] = useState<SchoolTerm[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [selectedTermId, setSelectedTermId] = useState("");
  const [isTermFormOpen, setIsTermFormOpen] = useState(false);
  const [termName, setTermName] = useState("");
  const [termStartDate, setTermStartDate] = useState("");
  const [termEndDate, setTermEndDate] = useState("");
  const [selectedClassId, setSelectedClassId] = useState("all");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [classId, setClassId] = useState("");
  const [date, setDate] = useState("");
  const [subject, setSubject] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [error, setError] = useState("");
  const [seatingOpen, setSeatingOpen] = useState(false);
  const [roomCount, setRoomCount] = useState("2");
  const [roomCapacity, setRoomCapacity] = useState("20");
  const [seatingPlan, setSeatingPlan] = useState<Array<SchoolStudent & { room: number; seat: number }>>([]);
  const [seatingError, setSeatingError] = useState("");
  const students = readStoredData<SchoolStudent[]>(studentsStorageKey, []);

  useEffect(() => {
    queueMicrotask(() => {
      setClasses(readStoredData(classesStorageKey, defaultClasses));
      setEntries(readStoredData(datesheetsStorageKey, []));
      setTerms(
        readStoredData<SchoolTerm[]>(termsStorageKey, []).map((term) => ({
          ...term,
          active: term.active !== false,
        })),
      );
      setHydrated(true);
    });
  }, []);

  const persist = (next: DatesheetEntry[]) => {
    setEntries(next);
    window.localStorage.setItem(datesheetsStorageKey, JSON.stringify(next));
  };

  const persistTerms = (next: SchoolTerm[]) => {
    setTerms(next);
    window.localStorage.setItem(termsStorageKey, JSON.stringify(next));
  };

  const selectedTerm = terms.find((term) => term.id === selectedTermId);
  const termEntries = entries.filter((entry) => entry.termId === selectedTermId);

  const visibleEntries = useMemo(
    () =>
      termEntries
        .filter((entry) => selectedClassId === "all" || entry.classId === selectedClassId)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [termEntries, selectedClassId],
  );

  const openTermForm = () => {
    setTermName("");
    setTermStartDate("");
    setTermEndDate("");
    setError("");
    setIsTermFormOpen(true);
  };

  const saveTerm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanName = termName.trim();
    if (!cleanName || !termStartDate || !termEndDate) {
      setError("Term name, start date, and end date are required.");
      return;
    }
    if (termEndDate < termStartDate) {
      setError("Term end date must be on or after the start date.");
      return;
    }
    if (terms.some((term) => term.name.trim().toLowerCase() === cleanName.toLowerCase())) {
      setError("A term with this name already exists.");
      return;
    }
    const term: SchoolTerm = {
      id: `term-${crypto.randomUUID()}`,
      name: cleanName,
      startDate: termStartDate,
      endDate: termEndDate,
      active: true,
    };
    persistTerms([...terms, term]);
    setSelectedTermId(term.id);
    setSelectedClassId("all");
    setIsTermFormOpen(false);
    setError("");
  };

  const toggleTerm = (termId: string) => {
    persistTerms(
      terms.map((term) =>
        term.id === termId ? { ...term, active: !term.active } : term,
      ),
    );
  };

  const openNew = (targetClassId = "") => {
    setEditingId(null);
    setClassId(targetClassId);
    setDate("");
    setSubject("");
    setStartTime("");
    setEndTime("");
    setError("");
    setIsFormOpen(true);
  };

  const openEdit = (entry: DatesheetEntry) => {
    setEditingId(entry.id);
    setClassId(entry.classId);
    setDate(entry.date);
    setSubject(entry.subject);
    setStartTime(entry.startTime);
    setEndTime(entry.endTime);
    setError("");
    setIsFormOpen(true);
  };

  const saveEntry = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const selectedClass = classes.find((item) => item.id === classId);
    const cleanSubject = subject.trim();

    if (!selectedTermId) {
      setError("Create and select a term before adding papers.");
      return;
    }
    if (!selectedClass || !date || !cleanSubject) {
      setError("Class, date, and subject are required.");
      return;
    }
    if (startTime && endTime && endTime <= startTime) {
      setError("End time must be later than the start time.");
      return;
    }
    const duplicate = entries.some(
      (entry) =>
        entry.termId === selectedTermId &&
        entry.classId === classId &&
        entry.id !== editingId &&
        entry.subject.trim().toLowerCase() === cleanSubject.toLowerCase(),
    );
    if (duplicate) {
      setError("A subject can only appear once in a class datesheet.");
      return;
    }

    const nextEntry: DatesheetEntry = {
      id: editingId ?? `datesheet-${crypto.randomUUID()}`,
      termId: selectedTermId,
      classId,
      date,
      subject: cleanSubject,
      startTime,
      endTime,
    };
    persist(
      editingId
        ? entries.map((entry) => (entry.id === editingId ? nextEntry : entry))
        : [...entries, nextEntry],
    );
    setIsFormOpen(false);
  };

  const removeEntry = (id: string) => persist(entries.filter((entry) => entry.id !== id));
  const downloadSeatingPlan = () => {
    if (!seatingPlan.length) return;

    const escapeHtml = (value: string) =>
      value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const rows = seatingPlan
      .slice()
      .sort((first, second) => first.room - second.room || first.seat - second.seat)
      .map((student) => {
        const studentClass = classes.find((item) => item.id === student.classId);
        return `<tr><td>${student.room}</td><td>${student.seat}</td><td>${escapeHtml(student.name)}</td><td>${escapeHtml(student.rollNumber)}</td><td>${escapeHtml(studentClass ? `${studentClass.name} - Section ${studentClass.section}` : "Unknown")}</td></tr>`;
      })
      .join("");
    const termLabel = selectedTerm ? escapeHtml(selectedTerm.name) : "Academic term";
    const documentHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Quizora Seating Plan</title>
          <style>
            body { font-family: Arial, sans-serif; color: #172033; margin: 32px; }
            h1 { margin-bottom: 4px; color: #0f4c5c; }
            p { color: #526174; margin-top: 4px; }
            table { border-collapse: collapse; margin-top: 24px; width: 100%; }
            th { background: #0f4c5c; color: white; }
            th, td { border: 1px solid #cbd5e1; padding: 9px 10px; text-align: left; }
            tr:nth-child(even) { background: #f1f5f9; }
          </style>
        </head>
        <body>
          <h1>Quizora Seating Plan</h1>
          <p>${termLabel} · Generated ${new Date().toLocaleDateString()}</p>
          <table>
            <thead><tr><th>Classroom</th><th>Seat</th><th>Student</th><th>Roll number</th><th>Class</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </body>
      </html>`;
    const blob = new Blob([documentHtml], { type: "application/msword" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `quizora-seating-plan-${selectedTerm?.id ?? "term"}.doc`;
    link.click();
    URL.revokeObjectURL(url);
  };
  const createSeatingPlan = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const rooms = Number.parseInt(roomCount, 10);
    const capacity = Number.parseInt(roomCapacity, 10);
    if (rooms < 1 || capacity < 2 || students.length > rooms * capacity) {
      setSeatingError(`Enter valid capacity for all ${students.length} students.`);
      return;
    }
    const buckets = new Map<string, SchoolStudent[]>();
    students.forEach((student) => buckets.set(student.classId, [...(buckets.get(student.classId) ?? []), student]));
    const ordered: SchoolStudent[] = [];
    while (buckets.size) {
      for (const [classId, bucket] of buckets) {
        const student = bucket.shift();
        if (student) ordered.push(student);
        if (!bucket.length) buckets.delete(classId);
      }
    }
    setSeatingPlan(ordered.map((student, index) => ({
      ...student,
      room: Math.floor(index / capacity) + 1,
      seat: (index % capacity) + 1,
    })));
    setSeatingError("");
    setSeatingOpen(false);
  };
  const className = (id: string) => {
    const item = classes.find((classGroup) => classGroup.id === id);
    return item ? `${item.name} — Section ${item.section}` : "Class unavailable";
  };

  if (!hydrated) {
    return <div className="min-h-96" aria-hidden="true" />;
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">Scheduling</p>
          <h1 className="mt-2 text-3xl font-semibold text-white">Datesheet</h1>
          <p className="mt-2 text-slate-400">Create a term first, then manage its datesheet and seating plan.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button className="rounded-xl border border-cyan-300/30 bg-cyan-300/10 px-4 py-3 text-sm font-semibold text-cyan-100 hover:bg-cyan-300/20" onClick={openTermForm} type="button">+ Create term</button>
          <button className="rounded-xl border border-indigo-300/30 bg-indigo-300/10 px-4 py-3 text-sm font-semibold text-indigo-100 hover:bg-indigo-300/20 disabled:cursor-not-allowed disabled:opacity-40" disabled={!selectedTerm} onClick={() => { setSeatingError(""); setSeatingOpen(true); }} type="button">Create seating plan</button>
          <button className="rounded-xl bg-cyan-300 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-40" disabled={!selectedTerm} onClick={() => openNew()} type="button">+ Add paper</button>
        </div>
      </header>

      {error ? <p className="rounded-xl border border-red-300/20 bg-red-400/10 px-4 py-3 text-sm text-red-200">{error}</p> : null}

      <section className="rounded-2xl border border-cyan-300/20 bg-cyan-300/5 p-5 shadow-xl shadow-slate-950/10 backdrop-blur-md">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">Step 1</p>
            <h2 className="mt-1 text-lg font-semibold text-white">Select a term</h2>
            <p className="mt-1 text-sm text-slate-400">All datesheet papers and seating plans belong to the selected term.</p>
          </div>
          <select className="rounded-xl border border-white/10 bg-slate-950/50 px-3 py-3 text-sm text-white outline-none focus:border-cyan-300/60 disabled:cursor-not-allowed disabled:opacity-50" disabled={!terms.length} onChange={(event) => { setSelectedTermId(event.target.value); setSelectedClassId("all"); setSeatingPlan([]); }} value={selectedTermId}>
            <option className="bg-slate-900" value="">{terms.length ? "Select a term" : "Create a term first"}</option>
            {terms.map((term) => <option className="bg-slate-900" key={term.id} value={term.id}>{term.name} · {formatDate(term.startDate)} - {formatDate(term.endDate)}</option>)}
          </select>
        </div>
      </section>

      {terms.length ? (
        <section className="rounded-2xl border border-white/10 bg-white/[0.05] p-5 shadow-xl shadow-slate-950/10 backdrop-blur-md">
          <div className="mb-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">Term management</p>
            <h2 className="mt-1 text-lg font-semibold text-white">Academic terms</h2>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {terms.map((term) => (
              <div className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-slate-950/20 p-4" key={term.id}>
                <div className="min-w-0">
                  <p className="truncate font-semibold text-white">{term.name}</p>
                  <p className="mt-1 text-xs text-slate-400">{formatDate(term.startDate)} - {formatDate(term.endDate)}</p>
                </div>
                <button className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ${term.active ? "border-emerald-300/30 bg-emerald-300/10 text-emerald-200" : "border-slate-500/30 bg-slate-500/10 text-slate-300"}`} onClick={() => toggleTerm(term.id)} type="button">
                  {term.active ? "Active" : "Inactive"}
                </button>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {!selectedTerm ? (
        <section className="rounded-2xl border border-white/10 bg-white/[0.05] p-10 text-center shadow-xl shadow-slate-950/10 backdrop-blur-md">
          <h2 className="text-xl font-semibold text-white">No term selected</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-slate-400">Create an academic term before adding papers, viewing its datesheet, or creating a seating plan.</p>
          <button className="mt-5 rounded-xl bg-cyan-300 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-200" onClick={openTermForm} type="button">Create your first term</button>
        </section>
      ) : null}

      {selectedTerm && seatingPlan.length ? (
        <section className="rounded-2xl border border-indigo-300/20 bg-indigo-300/5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-white">Seating plan</h2>
              <p className="mt-1 text-sm text-slate-400">Students from different classes are alternated across seats.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button className="rounded-lg border border-indigo-300/30 bg-indigo-300/10 px-3 py-2 text-sm font-semibold text-indigo-200 hover:bg-indigo-300/20 hover:text-white" onClick={downloadSeatingPlan} type="button">Download Word</button>
              <button className="text-sm font-semibold text-indigo-200 hover:text-white" onClick={() => setSeatingOpen(true)} type="button">Regenerate</button>
            </div>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {Array.from(new Set(seatingPlan.map((student) => student.room))).map((room) => (
              <div className="rounded-xl border border-white/10 bg-slate-950/25 p-4" key={room}>
                <h3 className="font-semibold text-white">Classroom {room}</h3>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {seatingPlan.filter((student) => student.room === room).map((student) => (
                    <div className="rounded-lg border border-white/10 px-3 py-2" key={student.id}>
                      <p className="text-xs text-indigo-200">Seat {student.seat} · {student.rollNumber}</p>
                      <p className="truncate text-sm font-semibold text-white">{student.name}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {selectedTerm ? <section className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.05] shadow-xl shadow-slate-950/10 backdrop-blur-md">
        <div className="flex flex-col gap-3 border-b border-white/10 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div><h2 className="text-lg font-semibold text-white">All classes</h2><p className="mt-1 text-sm text-slate-400">{visibleEntries.length} scheduled papers</p></div>
          <select className="rounded-xl border border-white/10 bg-slate-950/50 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300/60" onChange={(event) => setSelectedClassId(event.target.value)} value={selectedClassId}>
            <option className="bg-slate-900" value="all">All classes</option>
            {classes.map((item) => <option className="bg-slate-900" key={item.id} value={item.id}>{item.name} — Section {item.section}</option>)}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="bg-slate-950/30 text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-4">Date</th><th className="px-5 py-4">Day</th><th className="px-5 py-4">Time</th><th className="px-5 py-4">Grade / class</th><th className="px-5 py-4">Paper / subject</th><th className="px-5 py-4 text-right">Actions</th></tr></thead>
            <tbody className="divide-y divide-white/10">
            {visibleEntries.map((entry) => <tr className="text-slate-300 hover:bg-white/[0.04]" key={entry.id}><td className="px-5 py-4 whitespace-nowrap font-semibold text-white">{formatDate(entry.date)}</td><td className="px-5 py-4">{formatDay(entry.date)}</td><td className="px-5 py-4 whitespace-nowrap">{entry.startTime ? `${entry.startTime}${entry.endTime ? ` – ${entry.endTime}` : ""}` : "Not set"}</td><td className="px-5 py-4 font-semibold text-white">{className(entry.classId)}</td><td className="px-5 py-4 font-semibold text-cyan-200">{entry.subject}</td><td className="px-5 py-4 text-right whitespace-nowrap"><button className="mr-4 font-semibold text-cyan-200 hover:text-white" onClick={() => openEdit(entry)} type="button">Edit</button><button className="text-slate-400 hover:text-red-300" onClick={() => removeEntry(entry.id)} type="button">Delete</button></td></tr>)}
            {!visibleEntries.length ? <tr><td className="px-5 py-12 text-center text-slate-500" colSpan={6}>No papers scheduled yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </section> : null}

      {isTermFormOpen ? <Modal title="Create term" onClose={() => setIsTermFormOpen(false)}><form className="space-y-5" onSubmit={saveTerm}><label className="block text-sm font-medium text-slate-200">Term name<input className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none focus:border-cyan-300/60" onChange={(event) => setTermName(event.target.value)} placeholder="e.g. First Term 2026" value={termName} /></label><div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm font-medium text-slate-200">Start date<input className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none focus:border-cyan-300/60" onChange={(event) => setTermStartDate(event.target.value)} type="date" value={termStartDate} /></label><label className="block text-sm font-medium text-slate-200">End date<input className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none focus:border-cyan-300/60" onChange={(event) => setTermEndDate(event.target.value)} type="date" value={termEndDate} /></label></div><button className="w-full rounded-xl bg-cyan-300 px-4 py-3 text-sm font-bold text-slate-950" type="submit">Create term</button></form></Modal> : null}
      {seatingOpen ? <Modal title="Create seating plan" onClose={() => setSeatingOpen(false)}><form className="space-y-5" onSubmit={createSeatingPlan}><label className="block text-sm font-medium text-slate-200">Number of classrooms<input className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none focus:border-cyan-300/60" min="1" onChange={(event) => setRoomCount(event.target.value)} type="number" value={roomCount} /></label><label className="block text-sm font-medium text-slate-200">Students per classroom<input className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none focus:border-cyan-300/60" min="2" onChange={(event) => setRoomCapacity(event.target.value)} type="number" value={roomCapacity} /></label><p className="text-sm text-slate-400">{students.length} students currently enrolled.</p>{seatingError ? <p className="rounded-lg bg-red-400/10 px-3 py-2 text-sm text-red-200">{seatingError}</p> : null}<button className="w-full rounded-xl bg-indigo-300 px-4 py-3 text-sm font-bold text-slate-950" type="submit">Generate plan</button></form></Modal> : null}
      {isFormOpen ? <Modal title={editingId ? "Edit paper" : "Add paper"} onClose={() => setIsFormOpen(false)}><form className="space-y-5" onSubmit={saveEntry}><label className="block text-sm font-medium text-slate-200">Class<select className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none focus:border-cyan-300/60" onChange={(event) => setClassId(event.target.value)} value={classId}><option className="bg-slate-900" value="">Select a class</option>{classes.map((item) => <option className="bg-slate-900" key={item.id} value={item.id}>{item.name} — Section {item.section}</option>)}</select></label><label className="block text-sm font-medium text-slate-200">Subject<input className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none focus:border-cyan-300/60" onChange={(event) => setSubject(event.target.value)} placeholder="e.g. Mathematics" value={subject} /></label><label className="block text-sm font-medium text-slate-200">Exam date<input className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none focus:border-cyan-300/60" onChange={(event) => setDate(event.target.value)} type="date" value={date} /></label><div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm font-medium text-slate-200">Start time<input className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none focus:border-cyan-300/60" onChange={(event) => setStartTime(event.target.value)} type="time" value={startTime} /></label><label className="block text-sm font-medium text-slate-200">End time<input className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-3 text-white outline-none focus:border-cyan-300/60" onChange={(event) => setEndTime(event.target.value)} type="time" value={endTime} /></label></div><button className="w-full rounded-xl bg-cyan-300 px-4 py-3 text-sm font-bold text-slate-950" type="submit">{editingId ? "Save changes" : "Add to datesheet"}</button></form></Modal> : null}
    </div>
  );
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"><div className="w-full max-w-lg rounded-2xl border border-cyan-300/20 bg-[#0b1830] p-6 shadow-2xl shadow-black/40"><div className="mb-6 flex items-start justify-between gap-4"><h2 className="text-2xl font-semibold text-white">{title}</h2><button className="text-2xl text-slate-400 hover:text-white" onClick={onClose} type="button">×</button></div>{children}</div></div>;
}
