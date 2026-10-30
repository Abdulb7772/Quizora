export default function SupportPage() {
  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-wider text-cyan-300">
        Assistance
      </p>
      <h1 className="mt-2 text-3xl font-semibold text-white">Support</h1>
      <p className="mt-2 max-w-2xl text-slate-300">
        Handle school requests, escalations, and platform issues from one place.
      </p>
      <section className="mt-8 grid gap-5 md:grid-cols-2">
        {[
          ["Open requests", "School tickets and escalation tracking will appear here."],
          ["Knowledge base", "Guides and onboarding material for school admins and teachers."],
        ].map(([title, description]) => (
          <article
            className="rounded-2xl border border-white/10 bg-white/[0.07] p-6 shadow-xl shadow-slate-950/10 backdrop-blur-md"
            key={title}
          >
            <h2 className="text-lg font-semibold text-white">{title}</h2>
            <p className="mt-2 text-sm text-slate-400">{description}</p>
            <span className="mt-5 inline-block rounded-full bg-amber-300/10 px-2.5 py-1 text-xs font-medium text-amber-200">
              Planned
            </span>
          </article>
        ))}
      </section>
    </div>
  );
}
