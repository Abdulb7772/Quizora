import { EmptyState } from "@/components/school-admin/empty-state";

export default function StudentTestsPage() {
  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">
        Examinations
      </p>
      <h1 className="mt-2 text-3xl font-semibold text-slate-950">My tests</h1>
      <p className="mt-2 text-slate-600">
        Tests published and assigned to you by your school.
      </p>
      <div className="mt-8 grid gap-5 md:grid-cols-3">
        {[
          ["Available", "0", "Tests you can start"],
          ["In progress", "0", "Attempts awaiting submission"],
          ["Completed", "0", "Submitted attempts"],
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
      </div>
      <EmptyState
        description="Assigned tests will be listed here once your school publishes an examination."
        title="No tests available"
      />
    </div>
  );
}
