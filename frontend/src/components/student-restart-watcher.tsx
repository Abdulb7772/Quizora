"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";

import { loadStudentRestartRequest } from "@/app/(protected)/student/actions";

export function StudentRestartWatcher() {
  const { data: session } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState("");
  const checkingRef = useRef(false);
  const isTakingAssessment =
    pathname === "/student/tests" && searchParams.get("mode") === "exam";

  useEffect(() => {
    if (session?.user.role !== "student" || isTakingAssessment) return;
    let cancelled = false;

    const checkForRestart = async () => {
      if (checkingRef.current) return;
      checkingRef.current = true;
      try {
        const result = await loadStudentRestartRequest();
        if (cancelled) return;
        if (result.error) {
          setError(result.error);
          return;
        }
        setError("");
        if (result.attempt) {
          router.replace(
            `/student/tests?mode=exam&assessmentId=${encodeURIComponent(result.attempt.assessmentId)}&autoStart=1`,
          );
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? `Could not check for a test restart: ${loadError.message}`
              : "Could not check for a test restart.",
          );
        }
      } finally {
        checkingRef.current = false;
      }
    };

    void checkForRestart();
    const interval = window.setInterval(() => void checkForRestart(), 3000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [isTakingAssessment, pathname, router, session?.user.role]);

  return error ? (
    <p className="fixed bottom-4 right-4 z-50 max-w-md rounded-xl border border-rose-300/30 bg-slate-950 px-4 py-3 text-sm text-rose-200 shadow-xl" role="alert">
      {error}
    </p>
  ) : null;
}
