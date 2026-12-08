import type { ReactNode } from "react";
import { AppShell, type NavItem } from "@/components/app-shell";

const nav: NavItem[] = [
  { href: "/school", label: "Dashboard", icon: "🏫", exact: true },
  { href: "/school/students", label: "Students", icon: "🎓" },
  { href: "/school/teachers", label: "Teachers", icon: "👩‍🏫" },
  { href: "/school/classes", label: "Classes", icon: "🏷️" },
  { href: "/school/subjects", label: "Subjects", icon: "📚" },
  { href: "/school/attendance", label: "Attendance", icon: "✅" },
  { href: "/school/grades", label: "Grades", icon: "📝" },
  { href: "/school/fees", label: "Fees & Payments", icon: "💳" },
  { href: "/school/reports", label: "Reports", icon: "📈" },
];

export default function SchoolLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell title="School Management" subtitle="Students · Academics · Fees" accent="indigo" nav={nav}>
      {children}
    </AppShell>
  );
}
