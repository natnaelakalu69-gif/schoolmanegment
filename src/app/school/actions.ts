"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import {
  assessments,
  attendance,
  classSubjects,
  classes,
  feeInvoices,
  feePayments,
  grades,
  students,
  subjects,
  teachers,
} from "@/db/schema";
import {
  AppError,
  type ActionResult,
  errorResult,
  getDate,
  getInt,
  getMoneyCents,
  getString,
} from "@/lib/form";
import { formatMoney, todayISO } from "@/lib/format";
import { isAttendanceStatus, isFeeMethod, isStudentStatus } from "@/lib/school-config";

function refresh() {
  revalidatePath("/school", "layout");
}

function generateCode(prefix: string): string {
  return `${prefix}-${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 90 + 10)}`;
}

function requireId(formData: FormData, label: string): number {
  const id = getInt(formData, "id");
  if (!id || id <= 0) throw new AppError(`Missing ${label} reference.`);
  return id;
}

function readStudent(formData: FormData) {
  const firstName = getString(formData, "firstName");
  const lastName = getString(formData, "lastName");
  if (!firstName || !lastName) throw new AppError("First name and last name are required.");

  const status = getString(formData, "status") || "active";
  if (!isStudentStatus(status)) throw new AppError("Choose a valid student status.");

  return {
    firstName,
    lastName,
    gender: getString(formData, "gender") || null,
    dateOfBirth: getDate(formData, "dateOfBirth"),
    classId: getInt(formData, "classId"),
    enrolledOn: getDate(formData, "enrolledOn") ?? todayISO(),
    status,
    email: getString(formData, "email") || null,
    phone: getString(formData, "phone") || null,
    guardianName: getString(formData, "guardianName") || null,
    guardianPhone: getString(formData, "guardianPhone") || null,
    address: getString(formData, "address") || null,
  };
}

// ---------------------------------------------------------------
// Students
// ---------------------------------------------------------------
export async function createStudent(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const data = readStudent(formData);
    const studentCode = getString(formData, "studentCode") || generateCode("STU");
    await db.insert(students).values({ ...data, studentCode });
    refresh();
    return { ok: true, message: `Student ${data.firstName} ${data.lastName} added as ${studentCode}.` };
  } catch (error) {
    return errorResult(error);
  }
}

export async function updateStudent(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const id = requireId(formData, "student");
    const data = readStudent(formData);
    const studentCode = getString(formData, "studentCode");
    if (!studentCode) throw new AppError("Student code is required.");
    await db.update(students).set({ ...data, studentCode }).where(eq(students.id, id));
    refresh();
    return { ok: true, message: "Student profile updated." };
  } catch (error) {
    return errorResult(error);
  }
}

// ---------------------------------------------------------------
// Teachers
// ---------------------------------------------------------------
export async function createTeacher(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const firstName = getString(formData, "firstName");
    const lastName = getString(formData, "lastName");
    if (!firstName || !lastName) throw new AppError("First name and last name are required.");

    await db.insert(teachers).values({
      employeeCode: getString(formData, "employeeCode") || generateCode("EMP"),
      firstName,
      lastName,
      email: getString(formData, "email") || null,
      phone: getString(formData, "phone") || null,
      specialization: getString(formData, "specialization") || null,
      hireDate: getDate(formData, "hireDate") ?? todayISO(),
    });
    refresh();
    return { ok: true, message: `Teacher ${firstName} ${lastName} added.` };
  } catch (error) {
    return errorResult(error);
  }
}

export async function deleteTeacher(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const id = requireId(formData, "teacher");
    await db.delete(teachers).where(eq(teachers.id, id));
    refresh();
    return { ok: true, message: "Teacher removed. Their classes are now unassigned." };
  } catch (error) {
    return errorResult(error);
  }
}

// ---------------------------------------------------------------
// Subjects
// ---------------------------------------------------------------
export async function createSubject(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const name = getString(formData, "name");
    const code = getString(formData, "code").toUpperCase();
    if (!name || !code) throw new AppError("Subject code and name are required.");
    await db.insert(subjects).values({ code, name });
    refresh();
    return { ok: true, message: `Subject ${name} created.` };
  } catch (error) {
    return errorResult(error);
  }
}

export async function deleteSubject(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const id = requireId(formData, "subject");
    await db.delete(subjects).where(eq(subjects.id, id));
    refresh();
    return { ok: true, message: "Subject deleted." };
  } catch (error) {
    return errorResult(error);
  }
}

// ---------------------------------------------------------------
// Classes and class-subject assignments
// ---------------------------------------------------------------
export async function createClass(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const name = getString(formData, "name");
    const gradeLevel = getString(formData, "gradeLevel");
    const academicYear = getString(formData, "academicYear");
    if (!name || !gradeLevel || !academicYear) {
      throw new AppError("Name, grade level and academic year are required.");
    }
    await db.insert(classes).values({
      name,
      gradeLevel,
      academicYear,
      room: getString(formData, "room") || null,
      teacherId: getInt(formData, "teacherId"),
    });
    refresh();
    return { ok: true, message: `Class ${name} created.` };
  } catch (error) {
    return errorResult(error);
  }
}

export async function deleteClass(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const id = requireId(formData, "class");
    await db.delete(classes).where(eq(classes.id, id));
    refresh();
    return { ok: true, message: "Class deleted. Its students were unassigned." };
  } catch (error) {
    return errorResult(error);
  }
}

export async function assignSubject(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const classId = getInt(formData, "classId");
    if (!classId) throw new AppError("Missing class reference.");
    const subjectId = getInt(formData, "subjectId");
    if (!subjectId) throw new AppError("Choose a subject.");
    const teacherId = getInt(formData, "teacherId");
    await db
      .insert(classSubjects)
      .values({ classId, subjectId, teacherId })
      .onConflictDoUpdate({
        target: [classSubjects.classId, classSubjects.subjectId],
        set: { teacherId },
      });
    refresh();
    return { ok: true, message: "Subject assigned to class." };
  } catch (error) {
    return errorResult(error);
  }
}

export async function removeClassSubject(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const id = requireId(formData, "assignment");
    await db.delete(classSubjects).where(eq(classSubjects.id, id));
    refresh();
    return { ok: true, message: "Subject removed from class." };
  } catch (error) {
    return errorResult(error);
  }
}

// ---------------------------------------------------------------
// Attendance
// ---------------------------------------------------------------
export async function saveAttendance(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const classId = getInt(formData, "classId");
    if (!classId) throw new AppError("Choose a class.");
    const date = getDate(formData, "date");
    if (!date) throw new AppError("Choose a valid date.");

    const rows: { studentId: number; date: string; status: "present" | "absent" | "late" | "excused" }[] = [];
    for (const [key, value] of formData.entries()) {
      if (!key.startsWith("status-")) continue;
      const studentId = Number(key.slice("status-".length));
      const status = String(value);
      if (!Number.isInteger(studentId) || !isAttendanceStatus(status)) {
        throw new AppError("One of the attendance entries is invalid.");
      }
      rows.push({ studentId, date, status });
    }
    if (rows.length === 0) throw new AppError("There are no students to save.");

    await db
      .insert(attendance)
      .values(rows)
      .onConflictDoUpdate({
        target: [attendance.studentId, attendance.date],
        set: { status: sql`excluded.status` },
      });
    refresh();
    return { ok: true, message: `Attendance saved for ${rows.length} student(s) on ${date}.` };
  } catch (error) {
    return errorResult(error);
  }
}

// ---------------------------------------------------------------
// Assessments and grades
// ---------------------------------------------------------------
export async function createAssessment(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const title = getString(formData, "title");
    const classId = getInt(formData, "classId");
    const subjectId = getInt(formData, "subjectId");
    const term = getString(formData, "term");
    const maxScore = getInt(formData, "maxScore") ?? 100;
    if (!title || !classId || !subjectId || !term) {
      throw new AppError("Title, class, subject and term are required.");
    }
    if (maxScore <= 0 || maxScore > 1000) throw new AppError("Max score must be between 1 and 1000.");

    await db.insert(assessments).values({
      title,
      classId,
      subjectId,
      term,
      maxScore,
      assessedOn: getDate(formData, "assessedOn") ?? todayISO(),
    });
    refresh();
    return { ok: true, message: `Assessment "${title}" created. Now enter the scores.` };
  } catch (error) {
    return errorResult(error);
  }
}

export async function deleteAssessment(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const id = requireId(formData, "assessment");
    await db.delete(assessments).where(eq(assessments.id, id));
    refresh();
    return { ok: true, message: "Assessment and its scores deleted." };
  } catch (error) {
    return errorResult(error);
  }
}

export async function saveGrades(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const assessmentId = getInt(formData, "assessmentId");
    if (!assessmentId) throw new AppError("Missing assessment reference.");
    const [assessment] = await db.select().from(assessments).where(eq(assessments.id, assessmentId));
    if (!assessment) throw new AppError("Assessment not found.");

    const rows: { assessmentId: number; studentId: number; score: number | null }[] = [];
    for (const [key, value] of formData.entries()) {
      if (!key.startsWith("score-")) continue;
      const studentId = Number(key.slice("score-".length));
      if (!Number.isInteger(studentId)) throw new AppError("One of the score entries is invalid.");

      const raw = String(value).trim();
      let score: number | null = null;
      if (raw !== "") {
        const parsed = Number(raw);
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > assessment.maxScore) {
          throw new AppError(`Scores must be between 0 and ${assessment.maxScore}.`);
        }
        score = Math.round(parsed * 10) / 10;
      }
      rows.push({ assessmentId, studentId, score });
    }
    if (rows.length === 0) throw new AppError("No students found for this assessment.");

    await db
      .insert(grades)
      .values(rows)
      .onConflictDoUpdate({
        target: [grades.assessmentId, grades.studentId],
        set: { score: sql`excluded.score` },
      });
    refresh();
    return { ok: true, message: `Scores saved for ${rows.length} student(s).` };
  } catch (error) {
    return errorResult(error);
  }
}

// ---------------------------------------------------------------
// Fees
// ---------------------------------------------------------------
export async function createFeeInvoices(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const title = getString(formData, "title");
    const amountCents = getMoneyCents(formData, "amount");
    const dueDate = getDate(formData, "dueDate");
    if (!title) throw new AppError("Give the invoice a title.");
    if (amountCents === null || amountCents <= 0) throw new AppError("Enter an amount greater than zero.");
    if (!dueDate) throw new AppError("Choose a due date.");

    const studentId = getInt(formData, "studentId");
    let targetIds: number[];
    if (studentId) {
      targetIds = [studentId];
    } else {
      const classId = getInt(formData, "classId");
      if (!classId) throw new AppError("Choose a class or a specific student.");
      const rows = await db
        .select({ id: students.id })
        .from(students)
        .where(and(eq(students.classId, classId), eq(students.status, "active")));
      targetIds = rows.map((row) => row.id);
    }
    if (targetIds.length === 0) throw new AppError("No active students match this selection.");

    await db.insert(feeInvoices).values(
      targetIds.map((id) => ({
        studentId: id,
        title,
        amountCents,
        amountPaidCents: 0,
        dueDate,
      })),
    );
    refresh();
    return {
      ok: true,
      message: `Created ${targetIds.length} invoice(s) for ${formatMoney(amountCents)} each.`,
    };
  } catch (error) {
    return errorResult(error);
  }
}

export async function recordPayment(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const invoiceId = getInt(formData, "invoiceId");
    if (!invoiceId) throw new AppError("Missing invoice reference.");
    const amountCents = getMoneyCents(formData, "amount");
    const method = getString(formData, "method") || "cash";
    const reference = getString(formData, "reference") || null;
    if (amountCents === null || amountCents <= 0) throw new AppError("Enter a payment greater than zero.");
    if (!isFeeMethod(method)) throw new AppError("Choose a valid payment method.");

    await db.transaction(async (tx) => {
      const [invoice] = await tx.select().from(feeInvoices).where(eq(feeInvoices.id, invoiceId));
      if (!invoice) throw new AppError("Invoice not found.");
      const balance = invoice.amountCents - invoice.amountPaidCents;
      if (balance <= 0) throw new AppError("This invoice is already fully paid.");
      if (amountCents > balance) {
        throw new AppError(`Payment exceeds the outstanding balance of ${formatMoney(balance)}.`);
      }
      await tx.insert(feePayments).values({ invoiceId, amountCents, method, reference });
      await tx
        .update(feeInvoices)
        .set({ amountPaidCents: sql`${feeInvoices.amountPaidCents} + ${amountCents}` })
        .where(eq(feeInvoices.id, invoiceId));
    });

    refresh();
    return { ok: true, message: `Payment of ${formatMoney(amountCents)} recorded.` };
  } catch (error) {
    return errorResult(error);
  }
}

export async function deleteInvoice(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const id = requireId(formData, "invoice");
    await db.delete(feeInvoices).where(eq(feeInvoices.id, id));
    refresh();
  } catch (error) {
    return errorResult(error);
  }
  redirect("/school/fees");
}
