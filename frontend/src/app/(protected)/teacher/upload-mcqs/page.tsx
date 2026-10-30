export default function UploadMcqsPage() {
  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">
        Question bank
      </p>
      <h1 className="mt-2 text-3xl font-semibold text-slate-950">
        Upload MCQs
      </h1>
      <p className="mt-2 text-slate-600">
        Add a multiple-choice question to an authorized class and subject.
      </p>
      <form className="mt-8 max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="grid gap-5 md:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">
            Class
            <select className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3" disabled>
              <option>Select class</option>
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700">
            Subject
            <select className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3" disabled>
              <option>Select subject</option>
            </select>
          </label>
        </div>
        <label className="mt-5 block text-sm font-medium text-slate-700">
          Chapter or topic
          <input className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3" disabled placeholder="e.g. Algebraic expressions" />
        </label>
        <label className="mt-5 block text-sm font-medium text-slate-700">
          Question
          <textarea className="mt-2 min-h-28 w-full rounded-lg border border-slate-300 px-4 py-3" disabled placeholder="Write the question..." />
        </label>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {["A", "B", "C", "D"].map((option) => (
            <label className="text-sm font-medium text-slate-700" key={option}>
              Option {option}
              <input className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3" disabled placeholder={`Option ${option}`} />
            </label>
          ))}
        </div>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">
            Correct option
            <select className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3" disabled>
              <option>Select correct option</option>
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700">
            Difficulty
            <select className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3" disabled>
              <option>Select difficulty</option>
            </select>
          </label>
        </div>
        <button className="mt-6 rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white opacity-60" disabled type="button">
          Save question — coming soon
        </button>
      </form>
    </div>
  );
}
