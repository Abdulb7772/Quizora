"use client";

import { useEffect, useState } from "react";

import {
  loadActivityNotifications,
  markActivityNotificationRead,
  markAllActivityNotificationsRead,
} from "@/app/(protected)/super-admin/notifications/actions";

type ActivityNotification = {
  id: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
  schoolId: string | null;
  action: string;
  description: string;
  path: string | null;
  createdAt: string;
  read: boolean;
};

export function ActivityNotifications() {
  const [notifications, setNotifications] = useState<ActivityNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshNotifications = async () => {
    try {
      const result = await loadActivityNotifications();
      setNotifications(result.notifications);
      setUnreadCount(result.unreadCount);
      setError(null);
    } catch (loadError) {
      console.error("Activity notifications could not be loaded:", loadError);
      setError("Notifications could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    loadActivityNotifications()
      .then((result) => {
        if (!active) return;
        setNotifications(result.notifications);
        setUnreadCount(result.unreadCount);
        setError(null);
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        console.error("Activity notifications could not be loaded:", loadError);
        setError("Notifications could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const markRead = async (id: string) => {
    const result = await markActivityNotificationRead(id);
    if (result.error) {
      setError(result.error);
      return;
    }
    setNotifications((current) =>
      current.map((notification) =>
        notification.id === id ? { ...notification, read: true } : notification,
      ),
    );
    setUnreadCount((count) => Math.max(0, count - 1));
  };

  const markAllRead = async () => {
    const result = await markAllActivityNotificationsRead();
    if (result.error) {
      setError(result.error);
      return;
    }
    setNotifications((current) =>
      current.map((notification) => ({ ...notification, read: true })),
    );
    setUnreadCount(0);
  };

  return (
    <div className="relative">
      <button
        aria-expanded={open}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
        className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition hover:border-cyan-300/40 hover:text-white"
        onClick={() => {
          setOpen((value) => !value);
          if (!open) void refreshNotifications();
        }}
        type="button"
      >
        <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24">
          <path
            d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.7"
          />
        </svg>
        {unreadCount ? (
          <span className="absolute -right-1 -top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-cyan-300 px-1 text-[10px] font-bold text-slate-950">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <section
          aria-label="Activity notifications"
          className="absolute right-0 z-50 mt-3 w-[min(90vw,26rem)] overflow-hidden rounded-2xl border border-white/10 bg-[#0b1830] shadow-2xl shadow-black/50"
        >
          <header className="flex items-center justify-between gap-3 border-b border-white/10 p-4">
            <div>
              <h2 className="font-semibold text-white">Activity</h2>
              <p className="mt-1 text-xs text-slate-400">
                Sign-ins, page views, and account changes
              </p>
            </div>
            <button
              className="text-xs font-semibold text-cyan-200 hover:text-white disabled:text-slate-600"
              disabled={!unreadCount}
              onClick={() => void markAllRead()}
              type="button"
            >
              Mark all read
            </button>
          </header>
          <div className="max-h-[min(70vh,34rem)] overflow-y-auto">
            {loading ? (
              <p className="p-5 text-sm text-slate-400">Loading activity…</p>
            ) : error ? (
              <p className="p-5 text-sm text-rose-300" role="alert">{error}</p>
            ) : notifications.length ? (
              <ul className="divide-y divide-white/5">
                {notifications.map((notification) => (
                  <li
                    className={`p-4 transition ${notification.read ? "bg-transparent" : "bg-cyan-300/[0.06]"}`}
                    key={notification.id}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${notification.read ? "bg-slate-600" : "bg-cyan-300"}`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-white">
                          {notification.description}
                        </p>
                        <p className="mt-1 break-words text-xs text-slate-400">
                          {notification.actorName} · {notification.actorRole}
                          {notification.schoolId ? ` · ${notification.schoolId}` : ""}
                        </p>
                        <time
                          className="mt-1 block text-[11px] text-slate-500"
                          dateTime={notification.createdAt}
                        >
                          {new Date(notification.createdAt).toLocaleString()}
                        </time>
                        {!notification.read ? (
                          <button
                            className="mt-2 text-xs font-semibold text-cyan-200 hover:text-white"
                            onClick={() => void markRead(notification.id)}
                            type="button"
                          >
                            Mark read
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-5 text-sm text-slate-400">No activity recorded yet.</p>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}
