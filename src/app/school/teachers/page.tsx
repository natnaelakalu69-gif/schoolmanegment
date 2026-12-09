import { asc } from "drizzle-orm";
import { db } from "@/db";
import { teachers } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, EmptyState, Field, PageHeader, inputClass, tdClass, thClass, buttonStyles } from "@/components/ui";
import { createTeacher, deleteTeacher } from "@/app/school/actions";
import { fullName, formatDate } from "@/lib/format";
import { TableSearch } from "@/components/table-search";

export const dynamic = "force-dynamic";

export default async function TeachersPage() {
  const rows = await db.query.teachers.findMany({
    with: { classes: { columns: { id: true, name: true } } },
    orderBy: [asc(teachers.lastName), asc(teachers.firstName)],
  });

  return (
    <>
      <PageHeader title="Teachers" description="Teaching staff and their homeroom classes" />

      <details className="group mb-6 rounded-2xl border border-indigo-200 bg-white shadow-sm open:shadow-md">
        <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-semibold text-indigo-700">
          <span>➕ Add a teacher</span>
          <span className="text-xs font-normal text-slate-400 group-open:hidden">Show form</span>
        </summary>
        <div className="border-t border-slate-100 p-5">
          <ActionForm action={createTeacher} submitLabel="Add teacher" pendingLabel="Adding…">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Field label="Employee code" hint="Leave blank to auto-generate">
                <input name="employeeCode" placeholder="EMP-123456" className={inputClass} />
              </Field>
              <Field label="First name *">
                <input name="firstName" required className={inputClass} />
              </Field>
              <Field label="Last name *">
                <input name="lastName" required className={inputClass} />
              </Field>
              <Field label="Email">
                <input type="email" name="email" className={inputClass} />
              </Field>
              <Field label="Phone">
                <input name="phone" className={inputClass} />
              </Field>
              <Field label="Specialisation">
                <input name="specialization" placeholder="e.g. Mathematics" className={inputClass} />
              </Field>
              <Field label="Hire date">
                <input type="date" name="hireDate" className={inputClass} />
              </Field>
            </div>
          </ActionForm>
        </div>
      </details>

      <Card>
        <TableSearch placeholder="Search teachers by name, code, subject, or class…" />
        {rows.length === 0 ? (
          <EmptyState>No teachers yet. Add your first teacher above.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100">
              <thead>
                <tr>
                  <th className={thClass}>Teacher</th>
                  <th className={thClass}>Specialisation</th>
                  <th className={thClass}>Contact</th>
                  <th className={thClass}>Homeroom classes</th>
                  <th className={thClass}>Hired</th>
                  <th className={thClass}></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((teacher) => (
                  <tr key={teacher.id} className="align-top hover:bg-slate-50">
                    <td className={tdClass}>
                      <p className="font-medium text-slate-900">{fullName(teacher.firstName, teacher.lastName)}</p>
                      <p className="text-xs text-slate-500">{teacher.employeeCode}</p>
                    </td>
                    <td className={tdClass}>{teacher.specialization ?? "—"}</td>
                    <td className={tdClass}>
                      {teacher.email ?? "—"}
                      {teacher.phone && <div className="text-xs text-slate-500">{teacher.phone}</div>}
                    </td>
                    <td className={tdClass}>
                      {teacher.classes.length === 0 ? (
                        <span className="text-slate-400">None</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {teacher.classes.map((cls) => (
                            <Badge key={cls.id} tone="indigo">
                              {cls.name}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className={tdClass}>{formatDate(teacher.hireDate)}</td>
                    <td className={`${tdClass} text-right`}>
                      <ActionForm
                        action={deleteTeacher}
                        submitLabel="Delete"
                        pendingLabel="Deleting…"
                        tone="danger"
                        confirmMessage={`Delete ${teacher.firstName} ${teacher.lastName}? Their class assignments will be cleared.`}
                        buttonClassName={buttonStyles("danger", "sm")}
                        className="flex justify-end"
                        resetOnSuccess={false}
                      >
                        <input type="hidden" name="id" value={teacher.id} />
                      </ActionForm>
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
