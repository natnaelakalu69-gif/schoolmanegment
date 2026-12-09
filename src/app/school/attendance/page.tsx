import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { attendance, classes, students } from "@/db/schema";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, EmptyState, PageHeader, buttonStyles, inputClass, labelClass, tdClass, thClass } from "@/components/ui";
import { saveAttendance } from "@/app/school/actions";
import { formatDate, isISODate, todayISO } from "@/lib/format";
import { ATTENDANCE_OPTIONS, type AttendanceStatus } from "@/lib/school-config";
import { TableSearch } from "@/components/table-search";

export const dynamic = "force-dynamic";

const SELECTED_STYLES: Record<AttendanceStatus, string> = {
  present: "peer-checked:bg-emerald-600 peer-checked:border-emerald-600",
  absent: "peer-checked:bg-rose-600 peer-checked:border-rose-600",
  late: "peer-checked:bg-amber-500 peer-checked:border-amber-500",
  excused: "peer-checked:bg-sky-600 peer-checked:border-sky-600",
};

const BADGE_TONE: Record<AttendanceStatus, "green" | "red" | "amber" | "blue"> = {
  present: "green",
  absent: "red",
  late: "amber",
  excused: "blue",
};

type SearchParams = { classId?: string; date?: string };

export default async function AttendancePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const classOptions = await db.select({ id: classes.id, name: classes.name }).from(classes).orderBy(asc(classes.name));

  const selectedClassId = Number(sp.classId) || classOptions[0]?.id || 0;
  const date = isISODate(sp.date) ? sp.date : todayISO();

  if (!selectedClassId) {
    return (
      <>
        <PageHeader title="Attendance" description="Daily register" />
        <EmptyState>Create a class before taking attendance.</EmptyState>
      </>
    );
  }

  const roster = await db
    .select({
      id: students.id,
      code: students.studentCode,
      firstName: students.firstName,
      lastName: students.lastName,
    })
    .from(students)
    .where(and(eq(students.classId, selectedClassId), eq(students.status, "active")))
    .orderBy(asc(students.lastName), asc(students.firstName));

  const existing =
    roster.length > 0
      ? await db
          .select()
          .from(attendance)
          .where(and(eq(attendance.date, date), inArray(attendance.studentId, roster.map((s) => s.id))))
      : [];
  const recorded = new Map<number, AttendanceStatus>(existing.map((row) => [row.studentId, row.status]));

  const summary = ATTENDANCE_OPTIONS.map((option) => ({
    ...option,
    count: existing.filter((row) => row.status === option.value).length,
  }));

  return (
    <>
      <PageHeader
        title="Attendance"
        description={`Register for ${formatDate(date)}`}
      />

      <Card className="mb-6">
        <form method="get" className="flex flex-wrap items-end gap-3">
          <label className="w-64">
            <span className={labelClass}>Class</span>
            <select name="classId" defaultValue={selectedClassId} className={inputClass}>
              {classOptions.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className={labelClass}>Date</span>
            <input type="date" name="date" defaultValue={date} className={inputClass} />
          </label>
          <button type="submit" className={buttonStyles("neutral")}>
            Load register
          </button>
          <div className="ml-auto flex flex-wrap gap-2">
            {summary.map((item) => (
              <Badge key={item.value} tone={BADGE_TONE[item.value]}>
                {item.label}: {item.count}
              </Badge>
            ))}
          </div>
        </form>
      </Card>

      <Card
        title={`Students (${roster.length})`}
        description={existing.length > 0 ? "Attendance already recorded for this date — edit and save to update." : "Not yet recorded — defaults to Present."}
      >
        <TableSearch placeholder="Search students by name or code…" />
        {roster.length === 0 ? (
          <EmptyState>No active students in this class.</EmptyState>
        ) : (
          <ActionForm action={saveAttendance} submitLabel="Save attendance" pendingLabel="Saving…" resetOnSuccess={false}>
            <input type="hidden" name="classId" value={selectedClassId} />
            <input type="hidden" name="date" value={date} />
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead>
                  <tr>
                    <th className={thClass}>Code</th>
                    <th className={thClass}>Student</th>
                    <th className={thClass}>Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {roster.map((student) => {
                    const current = recorded.get(student.id);
                    return (
                      <tr key={student.id}>
                        <td className={`${tdClass} font-mono text-xs`}>{student.code}</td>
                        <td className={`${tdClass} font-medium text-slate-900`}>
                          {student.firstName} {student.lastName}
                        </td>
                        <td className={tdClass}>
                          <div className="flex flex-wrap gap-2">
                            {ATTENDANCE_OPTIONS.map((option) => (
                              <label key={option.value} className="cursor-pointer">
                                <input
                                  type="radio"
                                  name={`status-${student.id}`}
                                  value={option.value}
                                  defaultChecked={
                                    current ? current === option.value : option.value === "present"
                                  }
                                  className="peer sr-only"
                                />
                                <span
                                  className={`inline-block select-none rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-400 ${SELECTED_STYLES[option.value]}`}
                                >
                                  {option.label}
                                </span>
                              </label>
                            ))}
                          </div>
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
