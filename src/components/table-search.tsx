"use client";

import { useEffect, useRef, useState } from "react";
import { inputClass } from "@/components/ui";

/**
 * Client-side search box for server-rendered lists.
 *
 * It filters every table body row inside the nearest <main> element by the
 * text the row already shows (or an optional data-search value on the row).
 * This keeps the filter instant and works on pages whose lists are rendered
 * on the server.
 */
export function TableSearch({
  placeholder = "Search this list…",
  className = "",
}: {
  placeholder?: string;
  className?: string;
}) {
  const [query, setQuery] = useState("");
  const [counts, setCounts] = useState<{ shown: number; total: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const scope = root.closest("main") ?? document;

    function applyFilter() {
      const rows = Array.from(scope.querySelectorAll<HTMLTableRowElement>("tbody tr"));
      const term = query.trim().toLowerCase();
      let shown = 0;

      for (const row of rows) {
        const haystack = (row.dataset.search ?? row.textContent ?? "").toLowerCase();
        const match = term === "" || haystack.includes(term);
        row.style.display = match ? "" : "none";
        if (match) shown += 1;
      }

      setCounts((previous) =>
        previous && previous.shown === shown && previous.total === rows.length
          ? previous
          : { shown, total: rows.length },
      );
    }

    applyFilter();

    // Re-apply when server actions add or remove rows while a search is active.
    const observer = new MutationObserver(applyFilter);
    observer.observe(scope, { childList: true, subtree: true });

    return () => observer.disconnect();
  }, [query]);

  return (
    <div ref={rootRef} className={`mb-4 ${className}`}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <svg
            aria-hidden
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          >
            <circle cx="9" cy="9" r="6" />
            <path d="m14 14 4 4" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            className={`${inputClass} pl-9`}
          />
        </div>
        {query.trim() !== "" && (
          <>
            <span className="text-xs text-slate-500" aria-live="polite">
              {counts ? `${counts.shown} of ${counts.total} shown` : ""}
            </span>
            <button
              type="button"
              onClick={() => setQuery("")}
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Clear
            </button>
          </>
        )}
      </div>
    </div>
  );
}
