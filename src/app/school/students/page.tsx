import Link from "next/link";
import { and, asc, eq, ilike, or } from "drizzle-orm";
import { db } from "@/db";
import { classes, students } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, EmptyState, PageHeader, buttonStyles, inputClass, labelClass, tdClass, thClass } from "@/components/ui";
import { StudentFields } from "@/app/school/_components/student-fields";
import { createStudent } from "@/app/school/actions";
import { fullName } from "@/lib/format";
import { STUDENT_STATUS_TONE } from "@/lib/school-config";

export const dynamic = "force-dynamic";

type SearchParams = { q?: string; classId?: string };

export default async function StudentsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { q = "", classId = "" } = await searchParams;
  const term = q.trim();
  const classFilter = Number(classId) || null;

  const [classOptions, rows] = await Promise.all([
    db.select({ id: classes.id, name: classes.name }).from(classes).orderBy(asc(classes.name)),
    db.query.students.findMany({
      where: and(
        term
          ? or(
              ilike(students.firstName, `%${term}%`),
              ilike(students.lastName, `%${term}%`),
              ilike(students.studentCode, `%${term}%`),
            )
          : undefined,
        classFilter ? eq(students.classId, classFilter) : undefined,
      ),
      with: { class: true },
      orderBy: [asc(students.lastName), asc(students.firstName)],
      limit: 500,
    }),
  ]);

  return (
    <>
      <PageHeader title="Students" description="Enrolment, guardians and student records" />

      <details className="group mb-6 rounded-2xl border border-indigo-200 bg-white shadow-sm open:shadow-md">
        <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-semibold text-indigo-700">
          <span>➕ Add a new student</span>
          <span className="text-xs font-normal text-slate-400 group-open:hidden">Show form</span>
        </summary>
        <div className="border-t border-slate-100 p-5">
          <ActionForm action={createStudent} submitLabel="Add student" pendingLabel="Adding…">
            <StudentFields classes={classOptions} showCode />
          </ActionForm>
        </div>
      </details>

      <Card>
        <form method="get" className="mb-5 flex flex-wrap items-end gap-3">
          <label className="min-w-[220px] flex-1">
            <span className={labelClass}>Search</span>
            <input name="q" defaultValue={term} placeholder="Name or student code" className={inputClass} />
          </label>
          <label className="w-56">
            <span className={labelClass}>Class</span>
            <select name="classId" defaultValue={classId} className={inputClass}>
              <option value="">All classes</option>
              {classOptions.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className={buttonStyles("indigo")}>
            Filter
          </button>
          {(term || classFilter) && (
            <Link href="/school/students" className="text-sm text-slate-500 hover:underline">
              Clear
            </Link>
          )}
        </form>

        {rows.length === 0 ? (
          <EmptyState>No students match your filters.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100">
              <thead>
                <tr>
                  <th className={thClass}>Student</th>
                  <th className={thClass}>Class</th>
                  <th className={thClass}>Guardian</th>
                  <th className={thClass}>Contact</th>
                  <th className={thClass}>Status</th>
                  <th className={thClass}></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((student) => (
                  <tr key={student.id} className="hover:bg-slate-50">
                    <td className={tdClass}>
                      <Link href={`/school/students/${student.id}`} className="font-medium text-indigo-700 hover:underline">
                        {fullName(student.firstName, student.lastName)}
                      </Link>
                      <div className="text-xs text-slate-500">{student.studentCode}</div>
                    </td>
                    <td className={tdClass}>{student.class?.name ?? <span className="text-slate-400">Unassigned</span>}</td>
                    <td className={tdClass}>
                      {student.guardianName ?? "—"}
                      {student.guardianPhone && <div className="text-xs text-slate-500">{student.guardianPhone}</div>}
                    </td>
                    <td className={tdClass}>{student.email ?? student.phone ?? "—"}</td>
                    <td className={tdClass}>
                      <Badge tone={STUDENT_STATUS_TONE[student.status]}>{student.status}</Badge>
                    </td>
                    <td className={`${tdClass} text-right`}>
                      <Link href={`/school/students/${student.id}`} className="text-sm font-medium text-indigo-700 hover:underline">
                        View →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-4 text-xs text-slate-400">Showing {rows.length} student(s).</p>
      </Card>
    </>
  );
}
