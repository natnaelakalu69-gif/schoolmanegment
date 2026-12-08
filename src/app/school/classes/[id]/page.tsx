import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { classSubjects, classes, students, subjects, teachers } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, EmptyState, Field, LinkButton, PageHeader, StatCard, buttonStyles, inputClass, tdClass, thClass } from "@/components/ui";
import { assignSubject, removeClassSubject } from "@/app/school/actions";
import { fullName } from "@/lib/format";
import { STUDENT_STATUS_TONE } from "@/lib/school-config";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function ClassDetailPage({ params }: Props) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const cls = await db.query.classes.findFirst({
    where: eq(classes.id, id),
    with: {
      teacher: true,
      students: { orderBy: [asc(students.lastName), asc(students.firstName)] },
      classSubjects: { with: { subject: true, teacher: true } },
    },
  });
  if (!cls) notFound();

  const [subjectOptions, teacherOptions] = await Promise.all([
    db.select({ id: subjects.id, name: subjects.name }).from(subjects).orderBy(asc(subjects.name)),
    db
      .select({ id: teachers.id, firstName: teachers.firstName, lastName: teachers.lastName })
      .from(teachers)
      .orderBy(asc(teachers.lastName)),
  ]);

  const activeCount = cls.students.filter((s) => s.status === "active").length;
  const assignments = [...cls.classSubjects].sort((a, b) => a.subject.name.localeCompare(b.subject.name));

  return (
    <>
      <PageHeader
        title={`Class ${cls.name}`}
        description={`${cls.gradeLevel} · ${cls.academicYear}${cls.room ? ` · ${cls.room}` : ""}`}
        actions={
          <>
            <LinkButton href={`/school/attendance?classId=${cls.id}`} tone="emerald">
              Take attendance
            </LinkButton>
            <LinkButton href={`/school/grades?classId=${cls.id}`} tone="neutral">
              Assessments
            </LinkButton>
            <LinkButton href="/school/classes" tone="neutral">
              ← Classes
            </LinkButton>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Active students" value={activeCount} hint={`${cls.students.length} enrolled in total`} />
        <StatCard label="Class teacher" value={cls.teacher ? fullName(cls.teacher.firstName, cls.teacher.lastName) : "—"} accent="sky" />
        <StatCard label="Subjects" value={assignments.length} hint="Assigned to this class" accent="emerald" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card title="Roster" description="Students in this class" className="xl:col-span-2">
          {cls.students.length === 0 ? (
            <EmptyState>No students are assigned to this class yet. Assign them from the Students page.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead>
                  <tr>
                    <th className={thClass}>Student</th>
                    <th className={thClass}>Code</th>
                    <th className={thClass}>Guardian</th>
                    <th className={thClass}>Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cls.students.map((student) => (
                    <tr key={student.id} className="hover:bg-slate-50">
                      <td className={tdClass}>
                        <Link href={`/school/students/${student.id}`} className="font-medium text-indigo-700 hover:underline">
                          {fullName(student.firstName, student.lastName)}
                        </Link>
                      </td>
                      <td className={`${tdClass} font-mono text-xs`}>{student.studentCode}</td>
                      <td className={tdClass}>{student.guardianName ?? "—"}</td>
                      <td className={tdClass}>
                        <Badge tone={STUDENT_STATUS_TONE[student.status]}>{student.status}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Assign subject" description="Choose the subject and who teaches it">
          <ActionForm action={assignSubject} submitLabel="Assign to class" pendingLabel="Assigning…">
            <input type="hidden" name="classId" value={cls.id} />
            <Field label="Subject *">
              <select name="subjectId" required defaultValue="" className={inputClass}>
                <option value="" disabled>
                  Select a subject
                </option>
                {subjectOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Teacher">
              <select name="teacherId" defaultValue="" className={inputClass}>
                <option value="">Unassigned</option>
                {teacherOptions.map((t) => (
                  <option key={t.id} value={t.id}>
                    {fullName(t.firstName, t.lastName)}
                  </option>
                ))}
              </select>
            </Field>
          </ActionForm>
        </Card>
      </div>

      <Card className="mt-6" title="Subjects & teachers" description="Curriculum for this class">
        {assignments.length === 0 ? (
          <EmptyState>No subjects assigned yet.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100">
              <thead>
                <tr>
                  <th className={thClass}>Subject</th>
                  <th className={thClass}>Teacher</th>
                  <th className={thClass}></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {assignments.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className={tdClass}>{row.subject.name}</td>
                    <td className={tdClass}>{row.teacher ? fullName(row.teacher.firstName, row.teacher.lastName) : <span className="text-slate-400">Unassigned</span>}</td>
                    <td className={`${tdClass} text-right`}>
                      <ActionForm
                        action={removeClassSubject}
                        submitLabel="Remove"
                        pendingLabel="Removing…"
                        tone="danger"
                        confirmMessage={`Remove ${row.subject.name} from this class?`}
                        buttonClassName={buttonStyles("danger", "sm")}
                        className="flex justify-end"
                        resetOnSuccess={false}
                      >
                        <input type="hidden" name="id" value={row.id} />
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
