const plans = [
  {
    name: "Starter",
    description: "For schools beginning with digital practice tests.",
    status: "Plan definition pending",
  },
  {
    name: "Growth",
    description: "For schools managing multiple classes and subjects.",
    status: "Plan definition pending",
  },
  {
    name: "Enterprise",
    description: "For larger school groups and custom usage limits.",
    status: "Plan definition pending",
  },
];

export default function SubscriptionsPage() {
  return (
    <div>
      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">
          Platform operations
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-slate-950">
          Subscription management
        </h1>
        <p className="mt-2 text-slate-600">
          Configure plans and monitor school subscription status.
        </p>
      </div>
      <section className="mt-8 grid gap-5 md:grid-cols-3">
        {plans.map((plan) => (
          <article
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            key={plan.name}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-semibold text-slate-950">
                {plan.name}
              </h2>
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                Planned
              </span>
            </div>
            <p className="mt-3 min-h-12 text-sm text-slate-600">
              {plan.description}
            </p>
            <p className="mt-5 border-t border-slate-100 pt-4 text-xs text-slate-500">
              {plan.status}
            </p>
          </article>
        ))}
      </section>
      <section className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
        <h2 className="text-lg font-semibold text-slate-950">
          No subscriptions yet
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          Subscription records will appear after school onboarding and billing
          rules are implemented.
        </p>
      </section>
    </div>
  );
}
