import Link from "next/link";

export default function StudentDashboardPage() {
  return (
    <div>
      <div className="mb-8">
        <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">
          Student
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-slate-950">
          Welcome back
        </h1>
        <p className="mt-2 text-slate-600">
          View your assigned examinations and keep track of your progress.
        </p>
      </div>
      <section className="grid gap-5 md:grid-cols-3">
        {[
          ["Available tests", "0", "Tests assigned to you"],
          ["Completed tests", "0", "Your submitted attempts"],
          ["Average score", "—", "Calculated after grading"],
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
        <h2 className="text-lg font-semibold text-slate-950">Ready to practice?</h2>
        <p className="mt-2 text-sm text-slate-600">
          Your school&apos;s published tests will appear in the tests area.
        </p>
        <Link
          className="mt-5 inline-flex rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-500"
          href="/student/tests"
        >
          View my tests
        </Link>
      </section>
    </div>
  );
}
