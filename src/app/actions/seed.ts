"use server";

import { count } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  assessments,
  attendance,
  classSubjects,
  classes,
  customers,
  feeInvoices,
  feePayments,
  grades,
  productCategories,
  products,
  saleItems,
  sales,
  stockMovements,
  students,
  subjects,
  teachers,
} from "@/db/schema";
import { type ActionResult, errorResult } from "@/lib/form";
import { currentAcademicYear, toISODate } from "@/lib/format";
import { calculateTotals, type PaymentMethod } from "@/lib/pos-calc";

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** A Date `offset` days from today (negative = past), at noon local time. */
function dayOffset(offset: number): Date {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  return date;
}

export async function seedDemoData(_prev: ActionResult, _formData: FormData): Promise<ActionResult> {
  try {
    const [{ value: studentCount }] = await db.select({ value: count() }).from(students);
    const [{ value: productCount }] = await db.select({ value: count() }).from(products);
    if (studentCount > 0 || productCount > 0) {
      return { ok: false, message: "Demo data can only be loaded into an empty database." };
    }

    // ------------------------------------------------------------
    // School: teachers, subjects, classes
    // ------------------------------------------------------------
    const teacherData = [
      { employeeCode: "EMP-001", firstName: "Helen", lastName: "Carter", email: "h.carter@campus.example", phone: "555-0101", specialization: "Mathematics", hireDate: "2015-08-20" },
      { employeeCode: "EMP-002", firstName: "Samuel", lastName: "Ortiz", email: "s.ortiz@campus.example", phone: "555-0102", specialization: "English Language", hireDate: "2017-08-14" },
      { employeeCode: "EMP-003", firstName: "Priya", lastName: "Nair", email: "p.nair@campus.example", phone: "555-0103", specialization: "Science", hireDate: "2019-01-07" },
      { employeeCode: "EMP-004", firstName: "Marcus", lastName: "Bell", email: "m.bell@campus.example", phone: "555-0104", specialization: "History & Geography", hireDate: "2012-08-27" },
      { employeeCode: "EMP-005", firstName: "Leila", lastName: "Haddad", email: "l.haddad@campus.example", phone: "555-0105", specialization: "Visual Arts", hireDate: "2020-09-01" },
      { employeeCode: "EMP-006", firstName: "Tom", lastName: "Becker", email: "t.becker@campus.example", phone: "555-0106", specialization: "Physical Education", hireDate: "2018-08-22" },
    ];
    const teacherIds: number[] = [];
    for (const teacher of teacherData) {
      const [row] = await db.insert(teachers).values(teacher).returning({ id: teachers.id });
      teacherIds.push(row.id);
    }

    const subjectData = [
      { code: "MATH", name: "Mathematics" },
      { code: "ENG", name: "English" },
      { code: "SCI", name: "Science" },
      { code: "HIST", name: "History & Geography" },
      { code: "ART", name: "Visual Arts" },
      { code: "PE", name: "Physical Education" },
    ];
    const subjectIds: number[] = [];
    for (const subject of subjectData) {
      const [row] = await db.insert(subjects).values(subject).returning({ id: subjects.id });
      subjectIds.push(row.id);
    }

    const academicYear = currentAcademicYear();
    const classDefs = [
      { name: "5-A", gradeLevel: "Grade 5", room: "Room 101" },
      { name: "5-B", gradeLevel: "Grade 5", room: "Room 102" },
      { name: "6-A", gradeLevel: "Grade 6", room: "Room 201" },
      { name: "7-A", gradeLevel: "Grade 7", room: "Room 301" },
    ];
    const classIds: number[] = [];
    for (let i = 0; i < classDefs.length; i++) {
      const [row] = await db
        .insert(classes)
        .values({ ...classDefs[i], academicYear, teacherId: teacherIds[i % teacherIds.length] })
        .returning({ id: classes.id });
      classIds.push(row.id);
    }

    const assignments: (typeof classSubjects.$inferInsert)[] = [];
    for (const classId of classIds) {
      subjectIds.forEach((subjectId, index) => {
        assignments.push({ classId, subjectId, teacherId: teacherIds[index] });
      });
    }
    await db.insert(classSubjects).values(assignments);

    // ------------------------------------------------------------
    // School: students
    // ------------------------------------------------------------
    const firstNames = [
      "Olivia", "Liam", "Emma", "Noah", "Ava", "Ethan", "Sophia", "Mason", "Isabella", "Lucas", "Mia", "Logan",
      "Amelia", "James", "Harper", "Elijah", "Evelyn", "Benjamin", "Abigail", "Alexander", "Emily", "Daniel", "Ella", "Henry",
    ];
    const lastNames = [
      "Walker", "Patel", "Kim", "Rivera", "Chen", "Okafor", "Nguyen", "Brooks", "Silva", "Murphy", "Ahmed", "Foster",
      "Lopez", "Hughes", "Schmidt", "Dubois", "Kowalski", "Ito", "Reyes", "Morgan", "Hassan", "Lindqvist", "Price", "Ramos",
    ];

    const activeStudents: { id: number; classId: number }[] = [];
    for (let i = 0; i < firstNames.length; i++) {
      const firstName = firstNames[i];
      const lastName = lastNames[i];
      const classId = classIds[i % classIds.length];
      const isWithdrawn = i === firstNames.length - 1;
      const birthYear = 2026 - (10 + (i % 4));
      const [row] = await db
        .insert(students)
        .values({
          studentCode: `STU-${1001 + i}`,
          firstName,
          lastName,
          gender: i % 2 === 0 ? "female" : "male",
          dateOfBirth: `${birthYear}-${pad2(randInt(1, 12))}-${pad2(randInt(1, 28))}`,
          email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@family.example`,
          phone: `555-03${pad2(i)}`,
          address: `${randInt(10, 999)} Maple Street`,
          guardianName: `${pick(["Anna", "Robert", "Sarah", "Michael", "Linda"])} ${lastName}`,
          guardianPhone: `555-02${pad2(i)}`,
          classId,
          status: isWithdrawn ? "withdrawn" : "active",
          enrolledOn: toISODate(dayOffset(-200)),
        })
        .returning({ id: students.id });
      if (!isWithdrawn) activeStudents.push({ id: row.id, classId });
    }

    // ------------------------------------------------------------
    // School: attendance (last two weeks, weekdays only)
    // ------------------------------------------------------------
    const attendanceRows: (typeof attendance.$inferInsert)[] = [];
    for (let offset = -13; offset <= 0; offset++) {
      const day = dayOffset(offset).getDay();
      if (day === 0 || day === 6) continue;
      const date = toISODate(dayOffset(offset));
      for (const student of activeStudents) {
        const roll = Math.random();
        const status = roll < 0.85 ? "present" : roll < 0.92 ? "late" : roll < 0.97 ? "absent" : "excused";
        attendanceRows.push({ studentId: student.id, date, status });
      }
    }
    if (attendanceRows.length) await db.insert(attendance).values(attendanceRows);

    // ------------------------------------------------------------
    // School: assessments and grades
    // ------------------------------------------------------------
    for (const classId of classIds) {
      for (const subjectId of subjectIds.slice(0, 3)) {
        const definitions = [
          { title: "Midterm Exam", maxScore: 100, offset: -30 },
          { title: "Unit Quiz", maxScore: 20, offset: -10 },
        ];
        for (const def of definitions) {
          const [assessment] = await db
            .insert(assessments)
            .values({
              title: def.title,
              classId,
              subjectId,
              term: "Term 1",
              maxScore: def.maxScore,
              assessedOn: toISODate(dayOffset(def.offset)),
            })
            .returning({ id: assessments.id });

          const gradeRows = activeStudents
            .filter((student) => student.classId === classId)
            .map((student) => ({
              assessmentId: assessment.id,
              studentId: student.id,
              score:
                Math.random() < 0.05
                  ? null
                  : def.maxScore === 100
                    ? randInt(45, 100)
                    : randInt(8, 20),
            }));
          if (gradeRows.length) await db.insert(grades).values(gradeRows);
        }
      }
    }

    // ------------------------------------------------------------
    // School: fee invoices and payments
    // ------------------------------------------------------------
    for (const [index, student] of activeStudents.entries()) {
      const tuitionRoll = Math.random();
      const tuitionPaid = tuitionRoll < 0.6 ? 45000 : tuitionRoll < 0.8 ? 20000 : 0;
      const [tuition] = await db
        .insert(feeInvoices)
        .values({
          studentId: student.id,
          title: "Tuition — Term 1",
          amountCents: 45000,
          amountPaidCents: tuitionPaid,
          dueDate: toISODate(dayOffset(-20)),
        })
        .returning({ id: feeInvoices.id });
      if (tuitionPaid > 0) {
        await db.insert(feePayments).values({
          invoiceId: tuition.id,
          amountCents: tuitionPaid,
          method: pick(["cash", "card", "bank_transfer", "mobile"]),
          reference: `RC-${randInt(10000, 99999)}`,
        });
      }

      if (index % 2 === 0) {
        await db.insert(feeInvoices).values({
          studentId: student.id,
          title: "Activity fee — Term 1",
          amountCents: 12000,
          amountPaidCents: 0,
          dueDate: toISODate(dayOffset(25)),
        });
      }
    }

    // ------------------------------------------------------------
    // POS: categories, products, opening stock
    // ------------------------------------------------------------
    const categoryNames = ["Beverages", "Snacks", "Stationery", "Lunch"];
    const categoryIds = new Map<string, number>();
    for (const name of categoryNames) {
      const [row] = await db.insert(productCategories).values({ name }).returning({ id: productCategories.id });
      categoryIds.set(name, row.id);
    }

    const productDefs = [
      { sku: "BEV-001", name: "Orange Juice 250ml", emoji: "🧃", category: "Beverages", price: 250, cost: 120, stock: 40, taxable: true },
      { sku: "BEV-002", name: "Milk 250ml", emoji: "🥛", category: "Beverages", price: 150, cost: 90, stock: 30, taxable: true },
      { sku: "BEV-003", name: "Bottled Water 500ml", emoji: "💧", category: "Beverages", price: 100, cost: 40, stock: 80, taxable: true },
      { sku: "BEV-004", name: "Iced Tea", emoji: "🧋", category: "Beverages", price: 200, cost: 90, stock: 25, taxable: true },
      { sku: "BEV-005", name: "Hot Chocolate", emoji: "☕", category: "Beverages", price: 180, cost: 80, stock: 3, taxable: true },
      { sku: "SNK-001", name: "Potato Chips", emoji: "🥔", category: "Snacks", price: 150, cost: 80, stock: 50, taxable: true },
      { sku: "SNK-002", name: "Oatmeal Cookies", emoji: "🍪", category: "Snacks", price: 120, cost: 60, stock: 35, taxable: true },
      { sku: "SNK-003", name: "Chocolate Bar", emoji: "🍫", category: "Snacks", price: 110, cost: 55, stock: 4, taxable: true },
      { sku: "SNK-004", name: "Popcorn", emoji: "🍿", category: "Snacks", price: 130, cost: 60, stock: 20, taxable: true },
      { sku: "SNK-005", name: "Fresh Apple", emoji: "🍎", category: "Snacks", price: 80, cost: 35, stock: 40, taxable: false },
      { sku: "STA-001", name: "A4 Notebook", emoji: "📓", category: "Stationery", price: 350, cost: 200, stock: 60, taxable: true },
      { sku: "STA-002", name: "HB Pencil", emoji: "✏️", category: "Stationery", price: 50, cost: 20, stock: 150, taxable: true },
      { sku: "STA-003", name: "Gel Pen (Blue)", emoji: "🖊️", category: "Stationery", price: 90, cost: 35, stock: 2, taxable: true },
      { sku: "STA-004", name: "Safety Scissors", emoji: "✂️", category: "Stationery", price: 220, cost: 110, stock: 15, taxable: true },
      { sku: "STA-005", name: "Glue Stick", emoji: "🧴", category: "Stationery", price: 120, cost: 55, stock: 30, taxable: true },
      { sku: "LUN-001", name: "Chicken Wrap", emoji: "🌯", category: "Lunch", price: 450, cost: 250, stock: 20, taxable: true },
      { sku: "LUN-002", name: "Cheese Pizza Slice", emoji: "🍕", category: "Lunch", price: 300, cost: 150, stock: 25, taxable: true },
      { sku: "LUN-003", name: "Turkey Sandwich", emoji: "🥪", category: "Lunch", price: 350, cost: 180, stock: 18, taxable: true },
      { sku: "LUN-004", name: "Fruit Cup", emoji: "🍉", category: "Lunch", price: 200, cost: 100, stock: 12, taxable: false },
    ];

    const productRecords: { id: number; name: string; priceCents: number; taxable: boolean }[] = [];
    for (const def of productDefs) {
      const [row] = await db
        .insert(products)
        .values({
          sku: def.sku,
          name: def.name,
          emoji: def.emoji,
          categoryId: categoryIds.get(def.category) ?? null,
          priceCents: def.price,
          costCents: def.cost,
          stock: def.stock,
          lowStockThreshold: 5,
          taxable: def.taxable,
          active: true,
        })
        .returning({ id: products.id });
      productRecords.push({ id: row.id, name: def.name, priceCents: def.price, taxable: def.taxable });
      await db.insert(stockMovements).values({
        productId: row.id,
        change: def.stock,
        reason: "restock",
        note: "Opening stock",
      });
    }

    // ------------------------------------------------------------
    // POS: customers and past sales
    // ------------------------------------------------------------
    const customerRecords = [
      { name: "Maria Gonzalez", phone: "555-0142", email: "maria.g@family.example" },
      { name: "John Smith", phone: "555-0177", email: "john.smith@family.example" },
      { name: "Aisha Khan", phone: "555-0190", email: "aisha.k@family.example" },
      { name: "David Lee", phone: "555-0113", email: "david.lee@family.example" },
      { name: "Sophie Martin", phone: "555-0158", email: "sophie.m@family.example" },
    ];
    const customerIds: number[] = [];
    for (const customer of customerRecords) {
      const [row] = await db
        .insert(customers)
        .values({ ...customer, loyaltyPoints: randInt(0, 60) })
        .returning({ id: customers.id });
      customerIds.push(row.id);
    }

    const methods: PaymentMethod[] = ["cash", "card", "mobile"];
    const SALE_COUNT = 90;
    for (let i = 0; i < SALE_COUNT; i++) {
      const saleDate = dayOffset(-randInt(0, 13));
      saleDate.setHours(randInt(8, 18), randInt(0, 59), 0, 0);

      const itemCount = randInt(1, 4);
      const picked: { product: (typeof productRecords)[number]; quantity: number }[] = [];
      while (picked.length < itemCount) {
        const product = pick(productRecords);
        if (picked.some((entry) => entry.product.id === product.id)) continue;
        picked.push({ product, quantity: randInt(1, 3) });
      }

      const discountCents = Math.random() < 0.1 ? pick([100, 200, 500]) : 0;
      const totals = calculateTotals(
        picked.map((entry) => ({
          unitPriceCents: entry.product.priceCents,
          quantity: entry.quantity,
          taxable: entry.product.taxable,
        })),
        discountCents,
      );
      const method = pick(methods);
      const tendered = method === "cash" ? Math.ceil(totals.totalCents / 500) * 500 : totals.totalCents;

      const [sale] = await db
        .insert(sales)
        .values({
          receiptNumber: `RCP-${String(1000 + i)}`,
          customerId: Math.random() < 0.5 ? pick(customerIds) : null,
          subtotalCents: totals.subtotalCents,
          discountCents: totals.discountCents,
          taxCents: totals.taxCents,
          totalCents: totals.totalCents,
          paymentMethod: method,
          amountTenderedCents: tendered,
          changeCents: tendered - totals.totalCents,
          status: Math.random() < 0.03 ? "refunded" : "completed",
          createdAt: saleDate,
        })
        .returning({ id: sales.id });

      await db.insert(saleItems).values(
        picked.map((entry) => ({
          saleId: sale.id,
          productId: entry.product.id,
          productName: entry.product.name,
          unitPriceCents: entry.product.priceCents,
          quantity: entry.quantity,
          taxable: entry.product.taxable,
          lineTotalCents: entry.product.priceCents * entry.quantity,
        })),
      );
    }

    revalidatePath("/", "layout");
    return {
      ok: true,
      message: `Demo data loaded: ${activeStudents.length + 1} students, ${classIds.length} classes, ${productRecords.length} products and ${SALE_COUNT} sales.`,
    };
  } catch (error) {
    return errorResult(error);
  }
}
