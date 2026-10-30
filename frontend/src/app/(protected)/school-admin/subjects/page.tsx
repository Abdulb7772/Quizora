import { EmptyState } from "@/components/school-admin/empty-state";
import { SectionHeader } from "@/components/school-admin/section-header";

export default function SubjectsPage() {
  return (
    <div>
      <SectionHeader
        action="Add subject — coming soon"
        description="Define the subjects available for your classes and tests."
        eyebrow="Academics"
        title="Subjects"
      />
      <EmptyState
        description="Subjects will be linked to classes, questions, teachers, and tests."
        title="No subjects yet"
      />
    </div>
  );
}
