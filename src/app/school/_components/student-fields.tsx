import { Field, inputClass } from "@/components/ui";
import { todayISO } from "@/lib/format";
import { GENDER_OPTIONS, STUDENT_STATUS_OPTIONS } from "@/lib/school-config";

export type StudentFieldDefaults = {
  studentCode?: string;
  firstName?: string;
  lastName?: string;
  gender?: string | null;
  dateOfBirth?: string | null;
  classId?: number | null;
  enrolledOn?: string;
  status?: string;
  email?: string | null;
  phone?: string | null;
  guardianName?: string | null;
  guardianPhone?: string | null;
  address?: string | null;
};

/** Shared form fields for creating and editing a student. Rendered inside an ActionForm. */
export function StudentFields({
  classes,
  defaults = {},
  showCode = false,
}: {
  classes: { id: number; name: string }[];
  defaults?: StudentFieldDefaults;
  showCode?: boolean;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {showCode && (
        <Field label="Student code" hint="Leave blank to auto-generate">
          <input
            name="studentCode"
            defaultValue={defaults.studentCode ?? ""}
            placeholder="STU-123456"
            className={inputClass}
          />
        </Field>
      )}
      <Field label="First name *">
        <input name="firstName" required defaultValue={defaults.firstName ?? ""} className={inputClass} />
      </Field>
      <Field label="Last name *">
        <input name="lastName" required defaultValue={defaults.lastName ?? ""} className={inputClass} />
      </Field>
      <Field label="Gender">
        <select name="gender" defaultValue={defaults.gender ?? ""} className={inputClass}>
          <option value="">Not specified</option>
          {GENDER_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Date of birth">
        <input type="date" name="dateOfBirth" defaultValue={defaults.dateOfBirth ?? ""} className={inputClass} />
      </Field>
      <Field label="Class">
        <select name="classId" defaultValue={defaults.classId ?? ""} className={inputClass}>
          <option value="">Unassigned</option>
          {classes.map((cls) => (
            <option key={cls.id} value={cls.id}>
              {cls.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Enrolled on">
        <input
          type="date"
          name="enrolledOn"
          defaultValue={defaults.enrolledOn ?? todayISO()}
          className={inputClass}
        />
      </Field>
      <Field label="Status">
        <select name="status" defaultValue={defaults.status ?? "active"} className={inputClass}>
          {STUDENT_STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Email">
        <input type="email" name="email" defaultValue={defaults.email ?? ""} className={inputClass} />
      </Field>
      <Field label="Phone">
        <input name="phone" defaultValue={defaults.phone ?? ""} className={inputClass} />
      </Field>
      <Field label="Guardian name">
        <input name="guardianName" defaultValue={defaults.guardianName ?? ""} className={inputClass} />
      </Field>
      <Field label="Guardian phone">
        <input name="guardianPhone" defaultValue={defaults.guardianPhone ?? ""} className={inputClass} />
      </Field>
      <Field label="Address" className="sm:col-span-2 xl:col-span-3">
        <textarea name="address" rows={2} defaultValue={defaults.address ?? ""} className={inputClass} />
      </Field>
    </div>
  );
}
