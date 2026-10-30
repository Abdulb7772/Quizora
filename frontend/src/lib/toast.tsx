"use client";

import { createPortal } from "react-dom";
import toast from "react-hot-toast";

type ConfirmOptions = {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "default" | "danger";
  onConfirm: () => void;
};

export function showConfirmation(message: string) {
  toast.custom(
    (t) => {
      if (typeof document === "undefined") {
        return null;
      }

      return createPortal(
        <div
          className={`pointer-events-none fixed inset-0 z-[10000] flex items-center justify-center p-4 transition-opacity duration-200 ${
            t.visible ? "opacity-100" : "opacity-0"
          }`}
        >
          <div
            className="pointer-events-auto flex max-w-sm items-center gap-3 rounded-2xl border border-emerald-300/20 bg-slate-900/95 px-5 py-4 shadow-2xl shadow-slate-950/40 backdrop-blur"
            role="status"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-300/15 text-emerald-200">
              <svg
                aria-hidden="true"
                className="size-4"
                fill="none"
                viewBox="0 0 24 24"
              >
                <path
                  d="m5 12 5 5L20 7"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
            </span>
            <p className="text-sm font-semibold leading-5 text-white">
              {message}
            </p>
          </div>
        </div>,
        document.body,
      );
    },
    { duration: 3000, id: "confirmation-message" },
  );
}

export function showActivity(message: string) {
  toast.custom(
    (t) => (
      <div
        className={`flex items-center gap-3 rounded-xl border border-cyan-300/20 bg-slate-900/95 px-4 py-3 shadow-xl shadow-slate-950/30 backdrop-blur transition-all duration-200 ${
          t.visible
            ? "translate-x-0 opacity-100"
            : "translate-x-3 opacity-0"
        }`}
        role="status"
      >
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-cyan-300/15 text-cyan-200">
          <svg
            aria-hidden="true"
            className="size-4"
            fill="none"
            viewBox="0 0 24 24"
          >
            <path
              d="M12 8v4l2.5 2.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.8"
            />
          </svg>
        </span>
        <p className="text-sm font-medium leading-5 text-slate-100">
          {message}
        </p>
      </div>
    ),
    { duration: 2000, position: "top-right" },
  );
}

export function showError(message: string) {
  toast.error(message, { duration: 4000 });
}

export function confirmAction({
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "default",
  onConfirm,
}: ConfirmOptions) {
  toast.custom(
    (t) => {
      if (typeof document === "undefined") {
        return null;
      }

      const close = () => toast.dismiss(t.id);

      return createPortal(
        <div
          className={`fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm transition-opacity duration-200 ${
            t.visible ? "opacity-100" : "opacity-0"
          }`}
          onClick={close}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              close();
            }
          }}
        >
          <div
            aria-describedby={description ? `${t.id}-description` : undefined}
            aria-labelledby={`${t.id}-title`}
            aria-modal="true"
            className="w-full max-w-sm rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl shadow-slate-950/50"
            onClick={(event) => event.stopPropagation()}
            role="alertdialog"
          >
            <h2
              className="text-lg font-semibold text-white"
              id={`${t.id}-title`}
            >
              {title}
            </h2>
            {description ? (
              <p
                className="mt-2 text-sm leading-6 text-slate-400"
                id={`${t.id}-description`}
              >
                {description}
              </p>
            ) : null}
            <div className="mt-5 flex justify-end gap-2">
              <button
                autoFocus
                className="inline-flex h-10 items-center justify-center rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-semibold text-slate-200 transition hover:bg-white/10"
                onClick={close}
                type="button"
              >
                {cancelLabel}
              </button>
              <button
                className={`inline-flex h-10 items-center justify-center rounded-xl px-4 text-sm font-semibold text-white transition ${
                  tone === "danger"
                    ? "bg-rose-500 hover:bg-rose-400"
                    : "bg-gradient-to-r from-sky-500 to-cyan-400 hover:brightness-110"
                }`}
                onClick={() => {
                  close();
                  onConfirm();
                }}
                type="button"
              >
                {confirmLabel}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      );
    },
    { duration: 300000 },
  );
}
