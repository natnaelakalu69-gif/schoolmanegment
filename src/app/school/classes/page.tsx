import Link from "next/link";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { classes, teachers } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, EmptyState, Field, PageHeader, buttonStyles, inputClass, tdClass, thClass } from "@/components/ui";
import { createClass, deleteClass } from "@/app/school/actions";
import { currentAcademicYear, fullName } from "@/lib/format";
import { TableSearch } from "@/components/table-search";

export const dynamic = "force-dynamic";

export default async function ClassesPage() {
  const [classRows, teacherOptions] = await Promise.all([
    db.query.classes.findMany({
      with: { teacher: true, students: { columns: { id: true, status: true } } },
      orderBy: [asc(classes.name)],
    }),
    db
      .select({ id: teachers.id, firstName: teachers.firstName, lastName: teachers.lastName })
      .from(teachers)
      .orderBy(asc(teachers.lastName)),
  ]);

  return (
    <>
      <PageHeader title="Classes" description="Form groups, homerooms and room allocation" />

      <details className="group mb-6 rounded-2xl border border-indigo-200 bg-white shadow-sm open:shadow-md">
        <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-semibold text-indigo-700">
          <span>➕ Create a class</span>
          <span className="text-xs font-normal text-slate-400 group-open:hidden">Show form</span>
        </summary>
        <div className="border-t border-slate-100 p-5">
          <ActionForm action={createClass} submitLabel="Create class" pendingLabel="Creating…">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <Field label="Class name *">
                <input name="name" required placeholder="e.g. 5-A" className={inputClass} />
              </Field>
              <Field label="Grade level *">
                <input name="gradeLevel" required placeholder="e.g. Grade 5" className={inputClass} />
              </Field>
              <Field label="Academic year *">
                <input name="academicYear" required defaultValue={currentAcademicYear()} className={inputClass} />
              </Field>
              <Field label="Room">
                <input name="room" placeholder="e.g. Room 101" className={inputClass} />
              </Field>
              <Field label="Class teacher">
                <select name="teacherId" defaultValue="" className={inputClass}>
                  <option value="">Unassigned</option>
                  {teacherOptions.map((t) => (
                    <option key={t.id} value={t.id}>
                      {fullName(t.firstName, t.lastName)}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </ActionForm>
        </div>
      </details>

      <Card>
        <TableSearch placeholder="Search classes by name, grade, year, room, or teacher…" />
        {classRows.length === 0 ? (
          <EmptyState>No classes yet. Create your first class above.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100">
              <thead>
                <tr>
                  <th className={thClass}>Class</th>
                  <th className={thClass}>Grade</th>
                  <th className={thClass}>Year</th>
                  <th className={thClass}>Room</th>
                  <th className={thClass}>Class teacher</th>
                  <th className={thClass}>Active students</th>
                  <th className={thClass}></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classRows.map((cls) => (
                  <tr key={cls.id} className="hover:bg-slate-50">
                    <td className={tdClass}>
                      <Link href={`/school/classes/${cls.id}`} className="font-medium text-indigo-700 hover:underline">
                        {cls.name}
                      </Link>
                    </td>
                    <td className={tdClass}>{cls.gradeLevel}</td>
                    <td className={tdClass}>{cls.academicYear}</td>
                    <td className={tdClass}>{cls.room ?? "—"}</td>
                    <td className={tdClass}>{cls.teacher ? fullName(cls.teacher.firstName, cls.teacher.lastName) : "—"}</td>
                    <td className={tdClass}>
                      <Badge tone="indigo">{cls.students.filter((s) => s.status === "active").length}</Badge>
                    </td>
                    <td className={`${tdClass} text-right`}>
                      <div className="flex items-center justify-end gap-2">
                        <Link href={`/school/classes/${cls.id}`} className="text-sm font-medium text-indigo-700 hover:underline">
                          Open →
                        </Link>
                        <ActionForm
                          action={deleteClass}
                          submitLabel="Delete"
                          pendingLabel="Deleting…"
                          tone="danger"
                          confirmMessage={`Delete class ${cls.name}? Assessments and grades for it will be removed.`}
                          buttonClassName={buttonStyles("danger", "sm")}
                          className="inline-flex"
                          resetOnSuccess={false}
                        >
                          <input type="hidden" name="id" value={cls.id} />
                        </ActionForm>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
