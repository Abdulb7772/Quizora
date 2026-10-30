import { EmptyState } from "@/components/school-admin/empty-state";
import { SectionHeader } from "@/components/school-admin/section-header";

export default function DevicesPage() {
  return (
    <div>
      <SectionHeader
        description="Monitor browser sessions and devices currently taking exams."
        eyebrow="Operations"
        title="Online devices"
      />
      <div className="mt-8 grid gap-5 md:grid-cols-3">
        {[
          ["Connected", "0", "Devices currently online"],
          ["In examination", "0", "Active student attempts"],
          ["Attention needed", "0", "Disconnected or flagged"],
        ].map(([label, value, description]) => (
          <article className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 shadow-xl shadow-slate-950/10 backdrop-blur-md" key={label}>
            <p className="text-sm text-slate-300">{label}</p>
            <p className="mt-3 text-3xl font-semibold text-white">{value}</p>
            <p className="mt-2 text-xs text-slate-400">{description}</p>
          </article>
        ))}
      </div>
      <EmptyState
        description="Live device monitoring will be populated by the exam-attempt and session services."
        title="No online devices"
      />
    </div>
  );
}
