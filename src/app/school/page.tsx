import Link from "next/link";
import { asc, count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { assessments, attendance, classes, feeInvoices, students, teachers } from "@/db/schema";
import { Badge, Card, EmptyState, LinkButton, PageHeader, StatCard, tdClass, thClass } from "@/components/ui";
import { formatDate, formatMoney, fullName, percentage, todayISO } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function SchoolDashboardPage() {
  const today = todayISO();

  const [activeRows, teacherRows, classCountRows, invoiceRows, todayRows, classRows, recentAssessments, recentStudents] =
    await Promise.all([
      db.select({ value: count() }).from(students).where(eq(students.status, "active")),
      db.select({ value: count() }).from(teachers),
      db.select({ value: count() }).from(classes),
      db.select({ amount: feeInvoices.amountCents, paid: feeInvoices.amountPaidCents }).from(feeInvoices),
      db
        .select({ status: attendance.status, value: count() })
        .from(attendance)
        .where(eq(attendance.date, today))
        .groupBy(attendance.status),
      db.query.classes.findMany({
        with: { teacher: true, students: { columns: { id: true, status: true } } },
        orderBy: [asc(classes.name)],
      }),
      db.query.assessments.findMany({
        with: { class: true, subject: true },
        orderBy: [desc(assessments.id)],
        limit: 5,
      }),
      db.query.students.findMany({
        with: { class: true },
        orderBy: [desc(students.id)],
        limit: 6,
      }),
    ]);

  const activeStudents = activeRows[0]?.value ?? 0;
  const teacherCount = teacherRows[0]?.value ?? 0;
  const classCount = classCountRows[0]?.value ?? 0;

  const markedToday = todayRows.reduce((sum, row) => sum + row.value, 0);
  const attendedToday = todayRows
    .filter((row) => row.status === "present" || row.status === "late")
    .reduce((sum, row) => sum + row.value, 0);
  const attendanceRate = markedToday > 0 ? percentage(attendedToday, markedToday) : null;

  const outstanding = invoiceRows.reduce((sum, row) => sum + Math.max(0, row.amount - row.paid), 0);

  return (
    <>
      <PageHeader
        title="School dashboard"
        description={`Overview for ${formatDate(today)}`}
        actions={
          <>
            <LinkButton href="/school/attendance" tone="emerald">Take attendance</LinkButton>
            <LinkButton href="/school/students" tone="neutral">Manage students</LinkButton>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Active students" value={activeStudents} hint={`${classCount} classes`} />
        <StatCard label="Teachers" value={teacherCount} hint="On staff" accent="sky" />
        <StatCard
          label="Attendance today"
          value={attendanceRate === null ? "—" : `${attendanceRate}%`}
          hint={markedToday > 0 ? `${attendedToday} of ${markedToday} marked` : "Not taken yet"}
          accent="emerald"
        />
        <StatCard label="Outstanding fees" value={formatMoney(outstanding)} hint="Across all invoices" accent="amber" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card
          title="Class enrolment"
          description="Active students per class"
          className="xl:col-span-2"
          actions={<LinkButton href="/school/classes" tone="neutral" size="sm">All classes</LinkButton>}
        >
          {classRows.length === 0 ? (
            <EmptyState>No classes yet. Create one from the Classes page.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead>
                  <tr>
                    <th className={thClass}>Class</th>
                    <th className={thClass}>Grade</th>
                    <th className={thClass}>Class teacher</th>
                    <th className={thClass}>Students</th>
                    <th className={thClass}>Room</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {classRows.map((cls) => {
                    const active = cls.students.filter((s) => s.status === "active").length;
                    return (
                      <tr key={cls.id} className="hover:bg-slate-50">
                        <td className={tdClass}>
                          <Link href={`/school/classes/${cls.id}`} className="font-medium text-indigo-700 hover:underline">
                            {cls.name}
                          </Link>
                        </td>
                        <td className={tdClass}>{cls.gradeLevel}</td>
                        <td className={tdClass}>
                          {cls.teacher ? fullName(cls.teacher.firstName, cls.teacher.lastName) : "—"}
                        </td>
                        <td className={tdClass}>
                          <Badge tone="indigo">{active}</Badge>
                        </td>
                        <td className={tdClass}>{cls.room ?? "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Newest students" description="Most recently added">
          {recentStudents.length === 0 ? (
            <EmptyState>No students enrolled yet.</EmptyState>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentStudents.map((student) => (
                <li key={student.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <Link href={`/school/students/${student.id}`} className="text-sm font-medium text-slate-900 hover:underline">
                      {fullName(student.firstName, student.lastName)}
                    </Link>
                    <p className="text-xs text-slate-500">{student.class?.name ?? "Unassigned"}</p>
                  </div>
                  <span className="text-xs text-slate-400">{student.studentCode}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card
        className="mt-6"
        title="Latest assessments"
        description="Recently created tests and quizzes"
        actions={<LinkButton href="/school/grades" tone="neutral" size="sm">Grades</LinkButton>}
      >
        {recentAssessments.length === 0 ? (
          <EmptyState>No assessments yet.</EmptyState>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            {recentAssessments.map((assessment) => (
              <Link
                key={assessment.id}
                href={`/school/grades/${assessment.id}`}
                className="rounded-xl border border-slate-200 p-4 transition hover:border-indigo-300 hover:shadow-sm"
              >
                <p className="text-sm font-semibold text-slate-900">{assessment.title}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {assessment.class.name} · {assessment.subject.name}
                </p>
                <p className="mt-2 text-xs text-slate-400">
                  {formatDate(assessment.assessedOn)} · out of {assessment.maxScore}
                </p>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}
