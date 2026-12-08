import Link from "next/link";
import { count } from "drizzle-orm";
import { db } from "@/db";
import { classes, customers, products, sales, students, teachers } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { seedDemoData } from "@/app/actions/seed";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [[studentCount], [teacherCount], [classCount], [productCount], [customerCount], [saleCount]] =
    await Promise.all([
      db.select({ value: count() }).from(students),
      db.select({ value: count() }).from(teachers),
      db.select({ value: count() }).from(classes),
      db.select({ value: count() }).from(products),
      db.select({ value: count() }).from(customers),
      db.select({ value: count() }).from(sales),
    ]);

  const isEmpty = studentCount.value === 0 && productCount.value === 0;

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 px-6 py-12 text-white">
      <div className="mx-auto max-w-6xl">
        <header className="mb-10">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-300">Unified platform</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">Campus &amp; Counter</h1>
          <p className="mt-4 max-w-2xl text-base text-slate-300">
            Run the school and the school store from one system. Manage students, teachers, classes, attendance,
            grades and fees — and sell from a touch-friendly register with live stock, receipts and refunds.
          </p>
        </header>

        <div className="grid gap-6 md:grid-cols-2">
          <Link
            href="/school"
            className="group rounded-3xl bg-gradient-to-br from-indigo-500 to-blue-700 p-8 shadow-2xl ring-1 ring-white/10 transition hover:-translate-y-1"
          >
            <div className="text-4xl" aria-hidden>
              🏫
            </div>
            <h2 className="mt-4 text-2xl font-semibold">School Management</h2>
            <ul className="mt-4 space-y-1.5 text-sm text-indigo-100">
              <li>• Student profiles, guardians and enrolment</li>
              <li>• Teachers, classes and subject-to-teacher assignments</li>
              <li>• Daily attendance registers</li>
              <li>• Assessments, score entry and averages</li>
              <li>• Fee invoices, partial payments and balances</li>
            </ul>
            <div className="mt-6 flex items-center justify-between text-sm">
              <span className="text-indigo-100">
                {studentCount.value} students · {teacherCount.value} teachers · {classCount.value} classes
              </span>
              <span className="font-semibold group-hover:translate-x-1 transition">Open →</span>
            </div>
          </Link>

          <Link
            href="/pos"
            className="group rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-700 p-8 shadow-2xl ring-1 ring-white/10 transition hover:-translate-y-1"
          >
            <div className="text-4xl" aria-hidden>
              🧾
            </div>
            <h2 className="mt-4 text-2xl font-semibold">Point of Sale</h2>
            <ul className="mt-4 space-y-1.5 text-sm text-emerald-100">
              <li>• Fast register with search, SKU scan and categories</li>
              <li>• Cash, card and mobile payments with change</li>
              <li>• Discounts, tax and loyalty points for customers</li>
              <li>• Automatic stock deduction and low-stock alerts</li>
              <li>• Receipts, printing and one-click refunds</li>
            </ul>
            <div className="mt-6 flex items-center justify-between text-sm">
              <span className="text-emerald-100">
                {productCount.value} products · {saleCount.value} sales · {customerCount.value} customers
              </span>
              <span className="font-semibold group-hover:translate-x-1 transition">Open →</span>
            </div>
          </Link>
        </div>

        {isEmpty && (
          <section className="mt-10 rounded-3xl border border-white/10 bg-white/5 p-8">
            <h2 className="text-lg font-semibold">Start with demo data</h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-300">
              The database is empty. Load a realistic dataset — 24 students across 4 classes, attendance, exam scores,
              fee invoices, a 19-item school store and 90 past sales — so you can explore every screen right away.
            </p>
            <div className="mt-5">
              <ActionForm
                action={seedDemoData}
                submitLabel="Load demo data"
                pendingLabel="Generating demo data…"
                tone="emerald"
                resetOnSuccess={false}
              />
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
