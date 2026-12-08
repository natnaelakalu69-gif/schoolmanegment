import { notFound } from "next/navigation";
import { asc, count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { attendance, classes, feeInvoices, grades, students } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, EmptyState, LinkButton, PageHeader, StatCard, tdClass, thClass } from "@/components/ui";
import { StudentFields } from "@/app/school/_components/student-fields";
import { updateStudent } from "@/app/school/actions";
import { formatDate, formatMoney, fullName, percentage, todayISO } from "@/lib/format";
import {
  ATTENDANCE_OPTIONS,
  INVOICE_STATE_META,
  STUDENT_STATUS_TONE,
  invoiceState,
  letterGrade,
} from "@/lib/school-config";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function StudentProfilePage({ params }: Props) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const student = await db.query.students.findFirst({
    where: eq(students.id, id),
    with: { class: true },
  });
  if (!student) notFound();

  const [classOptions, attendanceRows, gradeRows, invoices] = await Promise.all([
    db.select({ id: classes.id, name: classes.name }).from(classes).orderBy(asc(classes.name)),
    db
      .select({ status: attendance.status, value: count() })
      .from(attendance)
      .where(eq(attendance.studentId, id))
      .groupBy(attendance.status),
    db.query.grades.findMany({
      where: eq(grades.studentId, id),
      with: { assessment: { with: { subject: true } } },
    }),
    db.query.feeInvoices.findMany({
      where: eq(feeInvoices.studentId, id),
      with: { payments: true },
      orderBy: [desc(feeInvoices.id)],
    }),
  ]);

  const today = todayISO();

  const attendanceTotal = attendanceRows.reduce((sum, row) => sum + row.value, 0);
  const attendedCount = attendanceRows
    .filter((row) => row.status === "present" || row.status === "late")
    .reduce((sum, row) => sum + row.value, 0);
  const attendanceRate = percentage(attendedCount, attendanceTotal);

  const percents: number[] = [];
  const bySubject = new Map<string, { total: number; count: number }>();
  for (const grade of gradeRows) {
    if (grade.score === null) continue;
    const pct = (grade.score / grade.assessment.maxScore) * 100;
    percents.push(pct);
    const subjectName = grade.assessment.subject.name;
    const entry = bySubject.get(subjectName) ?? { total: 0, count: 0 };
    entry.total += pct;
    entry.count += 1;
    bySubject.set(subjectName, entry);
  }
  const overallAverage = percents.length
    ? Math.round(percents.reduce((sum, value) => sum + value, 0) / percents.length)
    : null;
  const subjectAverages = [...bySubject.entries()]
    .map(([subject, entry]) => ({ subject, average: Math.round(entry.total / entry.count) }))
    .sort((a, b) => a.subject.localeCompare(b.subject));

  const balance = invoices.reduce((sum, inv) => sum + Math.max(0, inv.amountCents - inv.amountPaidCents), 0);

  return (
    <>
      <PageHeader
        title={fullName(student.firstName, student.lastName)}
        description={`${student.studentCode} · ${student.class?.name ?? "Unassigned"} · Enrolled ${formatDate(student.enrolledOn)}`}
        actions={
          <>
            <Badge tone={STUDENT_STATUS_TONE[student.status]}>{student.status}</Badge>
            <LinkButton href="/school/students" tone="neutral">
              ← All students
            </LinkButton>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Attendance rate"
          value={attendanceTotal > 0 ? `${attendanceRate}%` : "—"}
          hint={`${attendanceTotal} day(s) recorded`}
          accent="emerald"
        />
        <StatCard
          label="Average score"
          value={overallAverage === null ? "—" : `${overallAverage}% (${letterGrade(overallAverage)})`}
          hint={`${percents.length} graded assessment(s)`}
          accent="sky"
        />
        <StatCard label="Balance due" value={formatMoney(balance)} hint={balance > 0 ? "Payment outstanding" : "All clear"} accent="amber" />
        <StatCard label="Guardian" value={student.guardianName ?? "—"} hint={student.guardianPhone ?? "No phone on file"} accent="rose" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title="Attendance breakdown" description="All recorded school days">
          {attendanceTotal === 0 ? (
            <EmptyState>No attendance recorded yet.</EmptyState>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {ATTENDANCE_OPTIONS.map((option) => {
                const value = attendanceRows.find((row) => row.status === option.value)?.value ?? 0;
                return (
                  <div key={option.value} className="rounded-xl bg-slate-50 p-3">
                    <p className="text-xs font-semibold uppercase text-slate-500">{option.label}</p>
                    <p className="mt-1 text-xl font-semibold text-slate-900">
                      {value}
                      <span className="ml-1 text-xs font-normal text-slate-400">
                        ({percentage(value, attendanceTotal)}%)
                      </span>
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card title="Subject averages" description="Average of all graded assessments per subject">
          {subjectAverages.length === 0 ? (
            <EmptyState>No grades recorded yet.</EmptyState>
          ) : (
            <ul className="space-y-3">
              {subjectAverages.map((row) => (
                <li key={row.subject}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="font-medium text-slate-800">{row.subject}</span>
                    <span className="text-slate-600">
                      {row.average}% · {letterGrade(row.average)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-indigo-500" style={{ width: `${row.average}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-6" title="Score history">
        {gradeRows.length === 0 ? (
          <EmptyState>No assessment scores yet.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100">
              <thead>
                <tr>
                  <th className={thClass}>Subject</th>
                  <th className={thClass}>Assessment</th>
                  <th className={thClass}>Term</th>
                  <th className={thClass}>Score</th>
                  <th className={thClass}>Percent</th>
                  <th className={thClass}>Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {gradeRows.map((grade) => {
                  const pct = grade.score === null ? null : Math.round((grade.score / grade.assessment.maxScore) * 100);
                  return (
                    <tr key={grade.id}>
                      <td className={tdClass}>{grade.assessment.subject.name}</td>
                      <td className={tdClass}>{grade.assessment.title}</td>
                      <td className={tdClass}>{grade.assessment.term}</td>
                      <td className={tdClass}>
                        {grade.score === null ? "—" : `${grade.score} / ${grade.assessment.maxScore}`}
                      </td>
                      <td className={tdClass}>{pct === null ? "—" : `${pct}%`}</td>
                      <td className={tdClass}>{pct === null ? "—" : letterGrade(pct)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="mt-6" title="Fee invoices" description="Tuition and other charges">
        {invoices.length === 0 ? (
          <EmptyState>No invoices for this student.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100">
              <thead>
                <tr>
                  <th className={thClass}>Invoice</th>
                  <th className={thClass}>Due</th>
                  <th className={thClass}>Amount</th>
                  <th className={thClass}>Paid</th>
                  <th className={thClass}>Balance</th>
                  <th className={thClass}>Status</th>
                  <th className={thClass}></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => {
                  const state = invoiceState(inv.amountCents, inv.amountPaidCents, inv.dueDate, today);
                  const meta = INVOICE_STATE_META[state];
                  return (
                    <tr key={inv.id}>
                      <td className={tdClass}>{inv.title}</td>
                      <td className={tdClass}>{formatDate(inv.dueDate)}</td>
                      <td className={tdClass}>{formatMoney(inv.amountCents)}</td>
                      <td className={tdClass}>{formatMoney(inv.amountPaidCents)}</td>
                      <td className={tdClass}>{formatMoney(Math.max(0, inv.amountCents - inv.amountPaidCents))}</td>
                      <td className={tdClass}>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </td>
                      <td className={`${tdClass} text-right`}>
                        <a href={`/school/fees/${inv.id}`} className="text-sm font-medium text-indigo-700 hover:underline">
                          Open →
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="mt-6" title="Edit student profile" description="Changes apply immediately">
        <ActionForm action={updateStudent} submitLabel="Save changes" pendingLabel="Saving…" resetOnSuccess={false}>
          <input type="hidden" name="id" value={student.id} />
          <StudentFields
            classes={classOptions}
            showCode
            defaults={{
              studentCode: student.studentCode,
              firstName: student.firstName,
              lastName: student.lastName,
              gender: student.gender,
              dateOfBirth: student.dateOfBirth,
              classId: student.classId,
              enrolledOn: student.enrolledOn,
              status: student.status,
              email: student.email,
              phone: student.phone,
              guardianName: student.guardianName,
              guardianPhone: student.guardianPhone,
              address: student.address,
            }}
          />
        </ActionForm>
      </Card>
    </>
  );
}
