"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const isConnectionIssue = /ETIMEDOUT|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH|ECONNRESET|EAI_AGAIN/i.test(
    `${error.message} ${error.cause instanceof Error ? error.cause.message : ""}`,
  );

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-4 px-6 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-2xl" aria-hidden>
        ⚠️
      </span>
      <h1 className="text-xl font-semibold text-slate-900">
        {isConnectionIssue ? "Could not reach the database" : "Something went wrong"}
      </h1>
      <p className="text-sm text-slate-600">
        {isConnectionIssue
          ? "The database connection timed out. This is usually temporary — retry in a moment."
          : "An unexpected error occurred while loading this page."}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={reset}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
        >
          Try again
        </button>
        <Link
          href="/"
          className="rounded-lg bg-slate-200 px-4 py-2 text-sm font-medium text-slate-800 transition hover:bg-slate-300"
        >
          Go home
        </Link>
      </div>
      {error.digest && <p className="text-xs text-slate-400">Error digest: {error.digest}</p>}
    </main>
  );
}
