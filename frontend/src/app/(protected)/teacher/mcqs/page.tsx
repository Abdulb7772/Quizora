export default function UploadedMcqsPage() {
  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">
        Question bank
      </p>
      <h1 className="mt-2 text-3xl font-semibold text-slate-950">
        Uploaded MCQs
      </h1>
      <p className="mt-2 text-slate-600">
        Review questions created by you within your school workspace.
      </p>
      <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row">
          <input className="flex-1 rounded-lg border border-slate-300 px-4 py-3 text-sm" disabled placeholder="Search uploaded questions" />
          <select className="rounded-lg border border-slate-300 px-4 py-3 text-sm text-slate-500" disabled defaultValue="">
            <option value="">Filter subject</option>
          </select>
        </div>
      </div>
      <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
        <h2 className="text-lg font-semibold text-slate-950">No MCQs uploaded</h2>
        <p className="mt-2 text-sm text-slate-500">
          Questions you create will appear here for review and later test assignment.
        </p>
      </div>
    </div>
  );
}
