"use server";

import { ActivityLogModel } from "@backend/models/activity-log.model";
import { auth } from "@/auth";
import { getDatabase } from "@/lib/db/mongodb";

async function requireSuperAdmin() {
  const session = await auth();
  if (session?.user.role !== "super_admin" || !session.user.id) {
    throw new Error("Unauthorized.");
  }
  return session.user;
}

export async function loadActivityNotifications() {
  const user = await requireSuperAdmin();
  const model = new ActivityLogModel(await getDatabase());
  const [records, unreadCount] = await Promise.all([
    model.list(),
    model.unreadCount(user.id),
  ]);
  return {
    unreadCount,
    notifications: records.map((record) => ({
      id: record._id.toString(),
      actorName: record.actorName,
      actorEmail: record.actorEmail,
      actorRole: record.actorRole,
      schoolId: record.schoolId,
      action: record.action,
      description: record.description,
      path: record.path ?? null,
      createdAt: record.createdAt.toISOString(),
      read: record.readBy.includes(user.id),
    })),
  };
}

export async function markActivityNotificationRead(id: string) {
  const user = await requireSuperAdmin();
  const updated = await new ActivityLogModel(await getDatabase()).markRead(
    id,
    user.id,
  );
  return { error: updated ? null : "Notification was not found." };
}

export async function markAllActivityNotificationsRead() {
  const user = await requireSuperAdmin();
  await new ActivityLogModel(await getDatabase()).markAllRead(user.id);
  return { error: null };
}

export async function recordActivityPageView(path: string) {
  const session = await auth();
  if (
    !session?.user.id ||
    !session.user.role ||
    typeof path !== "string" ||
    path.length > 300 ||
    !path.startsWith("/")
  ) {
    return { error: "Invalid page-view event." };
  }

  const allowedPrefix = {
    super_admin: "/super-admin",
    school_admin: "/school-admin",
    teacher: "/teacher",
    student: "/student",
  }[session.user.role];
  if (!allowedPrefix || (path !== allowedPrefix && !path.startsWith(`${allowedPrefix}/`))) {
    return { error: "Page view is outside your authorized workspace." };
  }

  const safePath = path.split(/[?#]/, 1)[0];
  await new ActivityLogModel(await getDatabase()).record({
    actorId: session.user.id,
    actorName: session.user.name?.trim() || session.user.email || "Unknown user",
    actorEmail: session.user.email ?? "",
    actorRole: session.user.role,
    schoolId: session.user.schoolId,
    action: "page_view",
    description: `Viewed ${safePath}`,
    path: safePath,
  });
  return { error: null };
}
