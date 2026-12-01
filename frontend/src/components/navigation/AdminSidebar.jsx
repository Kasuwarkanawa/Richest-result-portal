import { NavLink } from "react-router-dom";

const sections = [
  {
    title: "Dashboard",
    items: [{ label: "Overview", to: "/admin/dashboard" }]
  },
  {
    title: "Academic Setup",
    items: [
      { label: "Departments", to: "/admin/academic/departments" },
      { label: "Programs", to: "/admin/academic/programs" },
      { label: "Regulations", to: "/admin/academic/regulations" },
      { label: "Batches", to: "/admin/academic/batches" },
      { label: "Semesters", to: "/admin/academic/semesters" },
      { label: "Subjects", to: "/admin/academic/subjects" },
      { label: "Grading Policies", to: "/admin/academic/grading-policies" },
      { label: "Curriculum Mappings", to: "/admin/academic/curriculum-mappings" }
    ]
  },
  {
    title: "Student Management",
    items: [
      { label: "Students", to: "/admin/students", end: true },
      { label: "Bulk Import", to: "/admin/students/import" }
    ]
  },
  {
  title: "Examination Workflow",
  items: [
    { label: "Exam Sessions", to: "/admin/exams/sessions" },
    { label: "Exam Registrations", to: "/admin/exams/registrations" },
    { label: "Registration Verification", to: "/admin/exams/registration-pdf" },
    { label: "Mark Import", to: "/admin/exams/marks/import", end: true },
    { label: "Mark Entries", to: "/admin/exams/marks", end: true }
  ]
},
  {
    title: "Result Workflow",
    items: [
      { label: "Results Processing", to: "/admin/results/processing" },
      { label: "Publish Workflow", to: "/admin/results/publish" }
    ]
  }
];

export default function AdminSidebar() {
  return (
    <aside className="flex h-screen w-72 flex-col border-r border-[#1E5A45] bg-[#0B2E24]">
      <div className="shrink-0 p-5">
        <div className="rounded-3xl border border-[#DCE7F7] bg-[#103D30] p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <img
              src="/college-logo.png"
              alt="College Logo"
              className="h-12 w-12 rounded-xl object-contain bg-white"
            />
            <div>
              <h2 className="text-base font-bold text-white">
                RICHEST Result Portal
              </h2>
              <p className="mt-1 text-sm text-[#C4D8CF]">Admin Panel</p>
            </div>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
        <div className="space-y-6">
          {sections.map((section) => (
            <div key={section.title}>
              <p className="mb-2 px-2 text-xs font-semibold uppercase tracking-wide text-[#C4D8CF]">
                {section.title}
              </p>

              <div className="space-y-1">
                {section.items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `block rounded-xl px-3 py-2.5 text-sm transition ${
                        isActive
                          ? "bg-[#176B4D] text-white shadow-sm font-semibold"
                          : "text-[#E1EEE8] hover:bg-[#176B4D]"
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}