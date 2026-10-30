import { EmptyState } from "@/components/school-admin/empty-state";
import { SectionHeader } from "@/components/school-admin/section-header";

export default function ScoresPage() {
  return (
    <div>
      <SectionHeader
        description="Review test scores, class performance, and student progress."
        eyebrow="Analytics"
        title="Test scores"
      />
      <div className="mt-8 rounded-2xl border border-white/10 bg-white/[0.06] p-6 shadow-xl shadow-slate-950/10 backdrop-blur-md">
        <div className="flex flex-col gap-3 sm:flex-row">
          <select className="rounded-xl border border-white/10 bg-slate-950/40 px-4 py-3 text-sm text-slate-400" disabled defaultValue="">
            <option value="">Select a test</option>
          </select>
          <button className="rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm font-medium text-slate-400" disabled type="button">
            Export report — coming soon
          </button>
        </div>
      </div>
      <EmptyState
        description="Scores will be calculated from server-validated attempts and displayed after tests are completed."
        title="No score reports yet"
      />
    </div>
  );
}
