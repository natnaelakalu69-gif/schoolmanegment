"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export type NavItem = {
  href: string;
  label: string;
  icon: string;
  exact?: boolean;
};

const accents = {
  indigo: "bg-indigo-600 text-white",
  emerald: "bg-emerald-600 text-white",
} as const;

/** Sidebar layout shared by the School and POS modules. */
export function AppShell({
  title,
  subtitle,
  accent,
  nav,
  children,
}: {
  title: string;
  subtitle: string;
  accent: keyof typeof accents;
  nav: NavItem[];
  children: ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen md:flex">
      <aside className="no-print bg-slate-900 text-slate-200 md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:overflow-y-auto">
        <div className="px-5 pb-2 pt-5">
          <Link href="/" className="text-xs uppercase tracking-widest text-slate-400 hover:text-white">
            ← All modules
          </Link>
          <h2 className="mt-3 text-lg font-semibold text-white">{title}</h2>
          <p className="text-xs text-slate-400">{subtitle}</p>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-4 pt-2 md:block md:space-y-1 md:overflow-visible">
          {nav.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex shrink-0 items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                  active ? accents[accent] : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <span aria-hidden>{item.icon}</span>
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
