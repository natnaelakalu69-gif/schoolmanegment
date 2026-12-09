import { asc } from "drizzle-orm";
import { db } from "@/db";
import { subjects } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Card, EmptyState, Field, PageHeader, buttonStyles, inputClass, tdClass, thClass } from "@/components/ui";
import { createSubject, deleteSubject } from "@/app/school/actions";
import { TableSearch } from "@/components/table-search";

export const dynamic = "force-dynamic";

export default async function SubjectsPage() {
  const rows = await db.select().from(subjects).orderBy(asc(subjects.name));

  return (
    <>
      <PageHeader title="Subjects" description="The curriculum catalogue. Assign subjects to classes from the Classes page." />

      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Add subject" className="xl:col-span-1">
          <ActionForm action={createSubject} submitLabel="Create subject" pendingLabel="Creating…">
            <Field label="Code *">
              <input name="code" required placeholder="e.g. MATH" className={`${inputClass} uppercase`} />
            </Field>
            <Field label="Name *">
              <input name="name" required placeholder="e.g. Mathematics" className={inputClass} />
            </Field>
          </ActionForm>
        </Card>

        <Card title={`All subjects (${rows.length})`} className="xl:col-span-2">
          <TableSearch placeholder="Search subjects by code or name…" />
          {rows.length === 0 ? (
            <EmptyState>No subjects yet.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead>
                  <tr>
                    <th className={thClass}>Code</th>
                    <th className={thClass}>Name</th>
                    <th className={thClass}></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((subject) => (
                    <tr key={subject.id} className="hover:bg-slate-50">
                      <td className={`${tdClass} font-mono text-xs`}>{subject.code}</td>
                      <td className={tdClass}>{subject.name}</td>
                      <td className={`${tdClass} text-right`}>
                        <ActionForm
                          action={deleteSubject}
                          submitLabel="Delete"
                          pendingLabel="Deleting…"
                          tone="danger"
                          confirmMessage={`Delete ${subject.name}? Its assignments and grades will be removed too.`}
                          buttonClassName={buttonStyles("danger", "sm")}
                          className="flex justify-end"
                          resetOnSuccess={false}
                        >
                          <input type="hidden" name="id" value={subject.id} />
                        </ActionForm>
                      </td>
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
