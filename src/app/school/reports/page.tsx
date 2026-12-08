import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { attendance, classes, feeInvoices, feePayments, students, subjects, teachers } from "@/db/schema";
import { Card, EmptyState, PageHeader, StatCard, tdClass, thClass } from "@/components/ui";
import { formatDate, formatDateTime, formatMoney, percentage, toISODate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function SchoolReportsPage() {
  const now = new Date();
  const today = toISODate(now);
  const monthStart = `${today.slice(0, 7)}-01`;

  const [
    studentRows,
    teacherRows,
    classRows,
    subjectRows,
    attendanceRows,
    monthAttendanceRows,
    invoiceRows,
    recentPayments,
    classCounts,
  ] = await Promise.all([
    db.select({ id: students.id, status: students.status }).from(students),
    db.select({ id: teachers.id }).from(teachers),
    db.select({ id: classes.id }).from(classes),
    db.select({ id: subjects.id }).from(subjects),
    db.select({ status: attendance.status }).from(attendance).where(eq(attendance.date, today)),
    db.select({ status: attendance.status }).from(attendance).where(sql`${attendance.date} >= ${monthStart}`),
    db.select({
      id: feeInvoices.id,
      amountCents: feeInvoices.amountCents,
      amountPaidCents: feeInvoices.amountPaidCents,
      dueDate: feeInvoices.dueDate,
    }).from(feeInvoices),
    db.query.feePayments.findMany({
      with: { invoice: { with: { student: true } } },
      orderBy: [desc(feePayments.paidAt)],
      limit: 8,
    }),
    db
      .select({
        id: classes.id,
        name: classes.name,
        gradeLevel: classes.gradeLevel,
        studentCount: sql<number>`count(${students.id})::int`,
      })
      .from(classes)
      .leftJoin(students, eq(students.classId, classes.id))
      .groupBy(classes.id, classes.name, classes.gradeLevel)
      .orderBy(classes.gradeLevel, classes.name),
  ]);

  const activeStudents = studentRows.filter((s) => s.status === "active").length;
  const totalStudents = studentRows.length;

  const attendanceSummary = (rows: { status: string }[]) => {
    const summary = { present: 0, absent: 0, late: 0, excused: 0, total: rows.length };
    for (const row of rows) {
      if (row.status in summary) summary[row.status as keyof typeof summary] += 1;
    }
    return summary;
  };
  const todayAttendance = attendanceSummary(attendanceRows);
  const monthAttendance = attendanceSummary(monthAttendanceRows);

  const totalInvoiced = invoiceRows.reduce((sum, r) => sum + r.amountCents, 0);
  const totalCollected = invoiceRows.reduce((sum, r) => sum + Math.min(r.amountPaidCents, r.amountCents), 0);
  const totalOutstanding = Math.max(0, totalInvoiced - totalCollected);
  const overdueInvoices = invoiceRows.filter((r) => r.amountPaidCents < r.amountCents && r.dueDate < today).length;
  const paidInvoices = invoiceRows.filter((r) => r.amountPaidCents >= r.amountCents).length;

  return (
    <>
      <PageHeader
        title="School reports"
        description="Summary of students, attendance, classes, and fee collection"
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active students" value={activeStudents} hint={`${totalStudents} total students`} accent="sky" />
        <StatCard label="Teachers" value={teacherRows.length} hint="Registered teachers" />
        <StatCard label="Classes" value={classRows.length} hint={`${subjectRows.length} subject(s)`} accent="amber" />
        <StatCard label="Fees outstanding" value={formatMoney(totalOutstanding)} hint={`${overdueInvoices} overdue invoice(s)`} accent="rose" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title="Attendance report" description="Daily and monthly attendance summary">
          <div className="space-y-5">
            <div>
              <p className="mb-2 text-sm font-medium text-slate-900">Today ({formatDate(today)})</p>
              {todayAttendance.total === 0 ? (
                <EmptyState>No attendance marked today.</EmptyState>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <MiniStat label="Present" value={todayAttendance.present} tone="text-emerald-700" />
                  <MiniStat label="Absent" value={todayAttendance.absent} tone="text-rose-700" />
                  <MiniStat label="Late" value={todayAttendance.late} tone="text-amber-700" />
                  <MiniStat label="Excused" value={todayAttendance.excused} tone="text-sky-700" />
                </div>
              )}
            </div>
            <div className="border-t border-slate-100 pt-4">
              <p className="mb-2 text-sm font-medium text-slate-900">This month ({today.slice(0, 7)})</p>
              {monthAttendance.total === 0 ? (
                <EmptyState>No attendance records this month.</EmptyState>
              ) : (
                <div className="space-y-2 text-sm">
                  <Row label="Present" value={`${monthAttendance.present} (${percentage(monthAttendance.present, monthAttendance.total)}%)`} />
                  <Row label="Absent" value={`${monthAttendance.absent} (${percentage(monthAttendance.absent, monthAttendance.total)}%)`} />
                  <Row label="Late" value={`${monthAttendance.late} (${percentage(monthAttendance.late, monthAttendance.total)}%)`} />
                  <Row label="Excused" value={`${monthAttendance.excused} (${percentage(monthAttendance.excused, monthAttendance.total)}%)`} />
                  <Row label="Total records" value={String(monthAttendance.total)} />
                </div>
              )}
            </div>
          </div>
        </Card>

        <Card title="Fees report" description="Invoice collection summary">
          {invoiceRows.length === 0 ? (
            <EmptyState>No fee invoices yet.</EmptyState>
          ) : (
            <div className="space-y-2 text-sm">
              <Row label="Total invoiced" value={formatMoney(totalInvoiced)} />
              <Row label="Collected" value={formatMoney(totalCollected)} />
              <Row label="Outstanding" value={formatMoney(totalOutstanding)} />
              <Row label="Invoices (paid / total)" value={`${paidInvoices} / ${invoiceRows.length}`} />
              <Row label="Overdue invoices" value={String(overdueInvoices)} />
              <div className="pt-2">
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${percentage(totalCollected, totalInvoiced)}%` }}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-500">{percentage(totalCollected, totalInvoiced)}% collected</p>
              </div>
            </div>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title="Students per class" description="Current class enrollment counts">
          {classCounts.length === 0 ? (
            <EmptyState>No classes yet.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead>
                  <tr>
                    <th className={thClass}>Class</th>
                    <th className={thClass}>Grade level</th>
                    <th className={thClass}>Students</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {classCounts.map((row) => (
                    <tr key={row.id}>
                      <td className={`${tdClass} font-medium text-slate-900`}>{row.name}</td>
                      <td className={tdClass}>{row.gradeLevel}</td>
                      <td className={tdClass}>{row.studentCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Recent fee payments" description="Latest recorded payments">
          {recentPayments.length === 0 ? (
            <EmptyState>No payments recorded yet.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead>
                  <tr>
                    <th className={thClass}>Date</th>
                    <th className={thClass}>Student</th>
                    <th className={thClass}>Amount</th>
                    <th className={thClass}>Method</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentPayments.map((p) => (
                    <tr key={p.id}>
                      <td className={tdClass}>{formatDateTime(p.paidAt)}</td>
                      <td className={tdClass}>
                        {p.invoice.student ? `${p.invoice.student.firstName} ${p.invoice.student.lastName}` : "—"}
                      </td>
                      <td className={`${tdClass} font-medium text-slate-900`}>{formatMoney(p.amountCents)}</td>
                      <td className={tdClass}>{p.method}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}

function MiniStat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`mt-1 text-lg font-semibold ${tone}`}>{value}</p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-slate-50 py-1.5 last:border-0">
      <span className="text-slate-600">{label}</span>
      <span className="font-medium text-slate-900">{value}</span>
    </div>
  );
}
