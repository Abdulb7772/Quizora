import Link from "next/link";

export default function TeacherDashboardPage() {
  return (
    <div>
      <div className="mb-8">
        <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">
          Teacher
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-slate-950">
          Teaching workspace
        </h1>
        <p className="mt-2 text-slate-600">
          Create and review multiple-choice questions for your authorized classes.
        </p>
      </div>
      <section className="grid gap-5 md:grid-cols-3">
        {[
          ["Uploaded MCQs", "0", "Questions created by you"],
          ["Subjects", "0", "Subjects assigned to you"],
          ["Draft questions", "0", "Questions awaiting review"],
        ].map(([label, value, description]) => (
          <article
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            key={label}
          >
            <p className="text-sm text-slate-500">{label}</p>
            <p className="mt-3 text-3xl font-semibold text-slate-950">{value}</p>
            <p className="mt-2 text-xs text-slate-500">{description}</p>
          </article>
        ))}
      </section>
      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-950">Question bank</h2>
        <p className="mt-2 text-sm text-slate-600">
          Upload individual MCQs now, then organize them into tests in the test builder.
        </p>
        <Link
          className="mt-5 inline-flex rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-500"
          href="/teacher/upload-mcqs"
        >
          Upload MCQs
        </Link>
      </section>
    </div>
  );
}
