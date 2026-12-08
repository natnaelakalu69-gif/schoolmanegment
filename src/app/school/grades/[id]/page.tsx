import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { assessments, grades, students } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, EmptyState, LinkButton, PageHeader, StatCard, inputClass, tdClass, thClass } from "@/components/ui";
import { saveGrades } from "@/app/school/actions";
import { formatDate, percentage } from "@/lib/format";
import { letterGrade } from "@/lib/school-config";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function GradeEntryPage({ params }: Props) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const assessment = await db.query.assessments.findFirst({
    where: eq(assessments.id, id),
    with: { class: true, subject: true },
  });
  if (!assessment) notFound();

  const roster = await db
    .select({ id: students.id, code: students.studentCode, firstName: students.firstName, lastName: students.lastName })
    .from(students)
    .where(and(eq(students.classId, assessment.classId), eq(students.status, "active")))
    .orderBy(asc(students.lastName), asc(students.firstName));

  const existing =
    roster.length > 0
      ? await db
          .select()
          .from(grades)
          .where(and(eq(grades.assessmentId, id), inArray(grades.studentId, roster.map((s) => s.id))))
      : [];
  const scoreByStudent = new Map<number, number | null>(existing.map((row) => [row.studentId, row.score]));

  const scores = existing.map((row) => row.score).filter((score): score is number => score !== null);
  const average = scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null;
  const averagePct = average === null ? null : percentage(average, assessment.maxScore);

  return (
    <>
      <PageHeader
        title={assessment.title}
        description={`${assessment.class.name} · ${assessment.subject.name} · ${assessment.term} · ${formatDate(assessment.assessedOn)}`}
        actions={
          <LinkButton href="/school/grades" tone="neutral">
            ← All assessments
          </LinkButton>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Max score" value={assessment.maxScore} />
        <StatCard label="Scored" value={`${scores.length} / ${roster.length}`} hint="Students with a score" accent="sky" />
        <StatCard
          label="Class average"
          value={average === null ? "—" : `${average}`}
          hint={averagePct === null ? "No scores yet" : `${averagePct}% · ${letterGrade(averagePct)}`}
          accent="emerald"
        />
        <StatCard
          label="Range"
          value={scores.length ? `${Math.min(...scores)} – ${Math.max(...scores)}` : "—"}
          hint="Lowest to highest"
          accent="amber"
        />
      </div>

      <Card className="mt-6" title="Score sheet" description={`Enter a score between 0 and ${assessment.maxScore}. Leave blank if absent or not yet graded.`}>
        {roster.length === 0 ? (
          <EmptyState>No active students are enrolled in {assessment.class.name}.</EmptyState>
        ) : (
          <ActionForm action={saveGrades} submitLabel="Save scores" pendingLabel="Saving…" resetOnSuccess={false}>
            <input type="hidden" name="assessmentId" value={assessment.id} />
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead>
                  <tr>
                    <th className={thClass}>Code</th>
                    <th className={thClass}>Student</th>
                    <th className={thClass}>Score</th>
                    <th className={thClass}>Percent</th>
                    <th className={thClass}>Grade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {roster.map((student) => {
                    const score = scoreByStudent.get(student.id) ?? null;
                    const pct = score === null ? null : percentage(score, assessment.maxScore);
                    return (
                      <tr key={student.id}>
                        <td className={`${tdClass} font-mono text-xs`}>{student.code}</td>
                        <td className={tdClass}>
                          <Link href={`/school/students/${student.id}`} className="font-medium text-indigo-700 hover:underline">
                            {student.firstName} {student.lastName}
                          </Link>
                        </td>
                        <td className={tdClass}>
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              name={`score-${student.id}`}
                              min={0}
                              max={assessment.maxScore}
                              step="0.5"
                              defaultValue={score ?? ""}
                              className={`${inputClass} w-28`}
                            />
                            <span className="text-xs text-slate-400">/ {assessment.maxScore}</span>
                          </div>
                        </td>
                        <td className={tdClass}>{pct === null ? "—" : `${pct}%`}</td>
                        <td className={tdClass}>
                          {pct === null ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            <Badge tone={pct >= 60 ? "green" : "red"}>{letterGrade(pct)}</Badge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </ActionForm>
        )}
      </Card>
    </>
  );
}
