import "server-only";

import { ActivityLogModel } from "@backend/models/activity-log.model";
import { getDatabase } from "@/lib/db/mongodb";

export type ActivityActor = {
  id: string;
  name: string | null | undefined;
  email: string | null | undefined;
  role: string;
  schoolId: string | null;
};

export async function writeActivity(
  actor: ActivityActor,
  event: { action: string; description: string; path?: string },
) {
  await new ActivityLogModel(await getDatabase()).record({
    actorId: actor.id,
    actorName: actor.name?.trim() || actor.email || "Unknown user",
    actorEmail: actor.email ?? "",
    actorRole: actor.role,
    schoolId: actor.schoolId,
    action: event.action,
    description: event.description,
    ...(event.path ? { path: event.path } : {}),
  });
}
