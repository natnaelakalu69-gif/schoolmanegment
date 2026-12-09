import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { assessments, classes, subjects } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, EmptyState, Field, LinkButton, PageHeader, buttonStyles, inputClass, tdClass, thClass } from "@/components/ui";
import { createAssessment, deleteAssessment } from "@/app/school/actions";
import { formatDate, todayISO } from "@/lib/format";
import { TableSearch } from "@/components/table-search";

export const dynamic = "force-dynamic";

type SearchParams = { classId?: string };

export default async function GradesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { classId = "" } = await searchParams;
  const classFilter = Number(classId) || null;

  const [rows, classOptions, subjectOptions] = await Promise.all([
    db.query.assessments.findMany({
      where: classFilter ? eq(assessments.classId, classFilter) : undefined,
      with: { class: true, subject: true, grades: { columns: { id: true, score: true } } },
      orderBy: [desc(assessments.assessedOn), desc(assessments.id)],
    }),
    db.select({ id: classes.id, name: classes.name }).from(classes).orderBy(asc(classes.name)),
    db.select({ id: subjects.id, name: subjects.name }).from(subjects).orderBy(asc(subjects.name)),
  ]);

  return (
    <>
      <PageHeader
        title="Assessments & grades"
        description="Create tests and quizzes, then enter each student's score"
        actions={
          <form method="get" className="flex items-center gap-2">
            <select name="classId" defaultValue={classId} className={`${inputClass} w-48`}>
              <option value="">All classes</option>
              {classOptions.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
            <button type="submit" className={buttonStyles("neutral")}>
              Filter
            </button>
          </form>
        }
      />

      <details className="group mb-6 rounded-2xl border border-indigo-200 bg-white shadow-sm open:shadow-md">
        <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-semibold text-indigo-700">
          <span>➕ Create an assessment</span>
          <span className="text-xs font-normal text-slate-400 group-open:hidden">Show form</span>
        </summary>
        <div className="border-t border-slate-100 p-5">
          <ActionForm action={createAssessment} submitLabel="Create assessment" pendingLabel="Creating…">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Field label="Title *">
                <input name="title" required placeholder="e.g. Midterm Exam" className={inputClass} />
              </Field>
              <Field label="Class *">
                <select name="classId" required defaultValue={classFilter ?? ""} className={inputClass}>
                  <option value="" disabled>
                    Select class
                  </option>
                  {classOptions.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Subject *">
                <select name="subjectId" required defaultValue="" className={inputClass}>
                  <option value="" disabled>
                    Select subject
                  </option>
                  {subjectOptions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Term *">
                <input name="term" required defaultValue="Term 1" className={inputClass} />
              </Field>
              <Field label="Max score *">
                <input name="maxScore" type="number" min="1" max="1000" required defaultValue={100} className={inputClass} />
              </Field>
              <Field label="Date">
                <input type="date" name="assessedOn" defaultValue={todayISO()} className={inputClass} />
              </Field>
            </div>
          </ActionForm>
        </div>
      </details>

      <Card>
        <TableSearch placeholder="Search assessments by title, class, subject, or term…" />
        {rows.length === 0 ? (
          <EmptyState>No assessments yet. Create one above, then enter scores.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100">
              <thead>
                <tr>
                  <th className={thClass}>Assessment</th>
                  <th className={thClass}>Class</th>
                  <th className={thClass}>Subject</th>
                  <th className={thClass}>Term</th>
                  <th className={thClass}>Date</th>
                  <th className={thClass}>Max</th>
                  <th className={thClass}>Scored</th>
                  <th className={thClass}></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((assessment) => {
                  const scored = assessment.grades.filter((g) => g.score !== null).length;
                  return (
                    <tr key={assessment.id} className="hover:bg-slate-50">
                      <td className={`${tdClass} font-medium text-slate-900`}>{assessment.title}</td>
                      <td className={tdClass}>{assessment.class.name}</td>
                      <td className={tdClass}>{assessment.subject.name}</td>
                      <td className={tdClass}>{assessment.term}</td>
                      <td className={tdClass}>{formatDate(assessment.assessedOn)}</td>
                      <td className={tdClass}>{assessment.maxScore}</td>
                      <td className={tdClass}>
                        <Badge tone={scored === assessment.grades.length && scored > 0 ? "green" : "amber"}>
                          {scored}/{assessment.grades.length}
                        </Badge>
                      </td>
                      <td className={`${tdClass} text-right`}>
                        <div className="flex items-center justify-end gap-2">
                          <LinkButton href={`/school/grades/${assessment.id}`} tone="indigo" size="sm">
                            Enter scores
                          </LinkButton>
                          <ActionForm
                            action={deleteAssessment}
                            submitLabel="Delete"
                            pendingLabel="Deleting…"
                            tone="danger"
                            confirmMessage={`Delete "${assessment.title}" and all its scores?`}
                            buttonClassName={buttonStyles("danger", "sm")}
                            className="inline-flex"
                            resetOnSuccess={false}
                          >
                            <input type="hidden" name="id" value={assessment.id} />
                          </ActionForm>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-4 text-xs text-slate-400">
          Looking for a student&apos;s averages? Open a student from the <Link href="/school/students" className="text-indigo-600 hover:underline">Students</Link> list.
        </p>
      </Card>
    </>
  );
}
