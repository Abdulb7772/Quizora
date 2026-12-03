"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { recordActivityPageView } from "@/app/(protected)/super-admin/notifications/actions";

export function ActivityPageTracker() {
  const pathname = usePathname();
  const lastRecordedPath = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || lastRecordedPath.current === pathname) {
      return;
    }
    lastRecordedPath.current = pathname;
    void recordActivityPageView(pathname).then((result) => {
      if (result.error) {
        console.error("Page-view activity could not be recorded:", result.error);
      }
    }).catch((error: unknown) => {
      console.error("Page-view activity could not be recorded:", error);
    });
  }, [pathname]);

  return null;
}
