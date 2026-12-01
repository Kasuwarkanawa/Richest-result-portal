import { useNavigate } from "react-router-dom";
import { clearAuthData, getStoredUser } from "../store/authStore";

const PORTALS = {
  student: {
    eyebrow: "STUDENT PORTAL",
    title: "Student Dashboard",
    intro: "View your academic information and access published examination results.",
    modules: [
      { title: "Published Results", description: "Search and view results that the college has officially published.", state: "Available", href: "/results" },
      { title: "Semester History", description: "Semester-by-semester result history and GPA/CGPA summary.", state: "Awaiting student result API" },
      { title: "Academic Profile", description: "Registration number, programme, department and current level.", state: "Awaiting student profile API" },
      { title: "Exam Registration", description: "View eligible examinations and registration status.", state: "Awaiting exam registration API" }
    ]
  },
  staff: {
    eyebrow: "STAFF PORTAL",
    title: "Staff Dashboard",
    intro: "A dedicated workspace for authorized academic staff and examination duties.",
    modules: [
      { title: "Assigned Classes", description: "Department and class assignments for the signed-in staff member.", state: "Awaiting staff assignment API" },
      { title: "Marks Entry", description: "Enter, validate and submit marks for assigned examination sessions.", state: "Awaiting Supabase marks workflow" },
      { title: "Bulk Marks Import", description: "Import marks using a validated CSV or Excel template.", state: "Awaiting staff-scoped import API" },
      { title: "Submission History", description: "Track drafts, submitted marks and verification feedback.", state: "Awaiting staff activity API" }
    ]
  },
  provost: {
    eyebrow: "PROVOST PORTAL",
    title: "Provost Dashboard",
    intro: "Institution-wide academic oversight, review and approval workspace.",
    modules: [
      { title: "Academic Overview", description: "Institution and department performance from verified academic records.", state: "Awaiting Supabase reporting API" },
      { title: "Result Review", description: "Review processed examination results before authorized publication.", state: "Awaiting approval workflow" },
      { title: "Department Reports", description: "Compare departmental outcomes and outstanding examination work.", state: "Awaiting reporting API" },
      { title: "Audit & Staff Activity", description: "Review authorized actions and examination workflow history.", state: "Awaiting audit API" }
    ]
  }
};

export default function RolePortalPage({ portal }) {
  const navigate = useNavigate();
  const user = getStoredUser();
  const config = PORTALS[portal] || PORTALS.student;

  const signOut = () => {
    clearAuthData();
    navigate("/login", { replace: true });
  };

  return (
    <main className="min-h-screen bg-[#0B2E24] px-4 py-6 text-white sm:px-6 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-col gap-5 rounded-3xl border border-[#24664D] bg-[#103D30] p-6 shadow-xl sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#176B4D] text-xl font-black">R</div>
            <div>
              <p className="text-xs font-bold tracking-[0.2em] text-[#A8D7BD]">{config.eyebrow}</p>
              <h1 className="mt-1 text-xl font-bold sm:text-2xl">RICHEST Result Management Portal</h1>
              <p className="mt-1 max-w-3xl text-xs leading-5 text-[#C4D8CF]">HAJIYA RAKIYA GERAWA COLLEGE OF HEALTH SCIENCE AND TECHNOLOGY KANO</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="min-w-0 text-right">
              <p className="truncate text-sm font-semibold">{user?.fullName || user?.name || "Portal User"}</p>
              <p className="text-xs text-[#B4D0C3]">{user?.role || portal.toUpperCase()}</p>
            </div>
            <button onClick={signOut} className="rounded-xl border border-[#4B8069] px-4 py-2 text-sm font-semibold hover:bg-[#176B4D]">Sign out</button>
          </div>
        </header>

        <section className="mt-8">
          <p className="text-sm font-semibold text-[#A8D7BD]">WELCOME</p>
          <h2 className="mt-2 text-3xl font-bold">{config.title}</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-[#C4D8CF]">{config.intro}</p>
        </section>

        <section className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {config.modules.map((module) => (
            <article key={module.title} className="flex min-h-52 flex-col rounded-2xl border border-[#24664D] bg-[#103D30] p-5 shadow-lg">
              <h3 className="text-lg font-bold">{module.title}</h3>
              <p className="mt-3 flex-1 text-sm leading-6 text-[#C4D8CF]">{module.description}</p>
              {module.href ? (
                <button onClick={() => navigate(module.href)} className="mt-5 w-full rounded-xl bg-[#176B4D] px-4 py-3 text-sm font-bold hover:bg-[#21845F]">Open results</button>
              ) : (
                <p className="mt-5 rounded-xl border border-dashed border-[#56866F] px-3 py-2 text-xs font-medium text-[#B4D0C3]">{module.state}</p>
              )}
            </article>
          ))}
        </section>

        <aside className="mt-8 rounded-2xl border border-[#8B7740] bg-[#3C351C] p-5 text-sm leading-6 text-[#F2E7B8]">
          <strong>Integration status:</strong> This portal route and role-based access are in place. Modules marked “Awaiting” are not yet connected to live database workflows; no student names, marks or sample records have been fabricated.
        </aside>
      </div>
    </main>
  );
}
