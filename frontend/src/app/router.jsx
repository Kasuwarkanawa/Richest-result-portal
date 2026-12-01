import { createBrowserRouter } from "react-router-dom";
import ProtectedRoute from "../components/common/ProtectedRoute";
import HomePage from "../pages/HomePage";
import LoginPage from "../pages/auth/LoginPage";
import AdminLayout from "../layouts/AdminLayout";

import DashboardPage from "../pages/admin/DashboardPage";
import DepartmentsPage from "../pages/admin/DepartmentsPage";
import ProgramsPage from "../pages/admin/ProgramsPage";
import RegulationsPage from "../pages/admin/RegulationsPage";
import BatchesPage from "../pages/admin/BatchesPage";
import SemestersPage from "../pages/admin/SemestersPage";
import SubjectsPage from "../pages/admin/SubjectsPage";
import GradingPoliciesPage from "../pages/admin/GradingPoliciesPage";
import CurriculumMappingsPage from "../pages/admin/CurriculumMappingsPage";
import StudentsPage from "../pages/admin/StudentsPage";
import StudentImportPage from "../pages/admin/StudentImportPage";
import ExamSessionsPage from "../pages/admin/ExamSessionsPage";
import ExamRegistrationsPage from "../pages/admin/ExamRegistrationsPage";
import RegistrationPdfExportPage from "../pages/admin/RegistrationPdfExportPage";
import MarkImportPage from "../pages/admin/MarkImportPage";
import MarkEntriesPage from "../pages/admin/MarkEntriesPage";
import ResultsProcessingPage from "../pages/admin/ResultsProcessingPage";
import PublishWorkflowPage from "../pages/admin/PublishWorkflowPage";

import ResultSearchPage from "../pages/public-results/ResultSearchPage";
import ResultViewPage from "../pages/public-results/ResultViewPage";
import ResultHistoryPage from "../pages/public-results/ResultHistoryPage";

const R = {
  SUPER_ADMIN: "SUPER_ADMIN",
  EXAM_CELL_ADMIN: "EXAM_CELL_ADMIN",
  DEPARTMENT_ADMIN: "DEPARTMENT_ADMIN",
  DATA_ENTRY_OPERATOR: "DATA_ENTRY_OPERATOR",
  VERIFIER: "VERIFIER"
};
const ALL = Object.values(R);
const ACADEMIC_READ = ALL;
const ACADEMIC_WRITE = [R.SUPER_ADMIN, R.EXAM_CELL_ADMIN];
const STUDENT_READ = ALL;
const STUDENT_WRITE = [R.SUPER_ADMIN, R.EXAM_CELL_ADMIN, R.DEPARTMENT_ADMIN];
const EXAM_READ = ALL;
const EXAM_WRITE = [R.SUPER_ADMIN, R.EXAM_CELL_ADMIN];
const REGISTRATION_WRITE = [R.SUPER_ADMIN, R.EXAM_CELL_ADMIN, R.DEPARTMENT_ADMIN];
const MARK_READ = ALL;
const MARK_WRITE = [R.SUPER_ADMIN, R.EXAM_CELL_ADMIN, R.DEPARTMENT_ADMIN, R.DATA_ENTRY_OPERATOR];
const VERIFY = [R.SUPER_ADMIN, R.EXAM_CELL_ADMIN, R.VERIFIER];
const RESULT_READ = [R.SUPER_ADMIN, R.EXAM_CELL_ADMIN, R.DEPARTMENT_ADMIN, R.VERIFIER];
const RESULT_PROCESS = VERIFY;
const PUBLISH_READ = RESULT_READ;
const PUBLISH_WRITE = [R.SUPER_ADMIN, R.EXAM_CELL_ADMIN];

const guard = (element, allowedRoles = ALL) => (
  <ProtectedRoute allowedRoles={allowedRoles}>{element}</ProtectedRoute>
);

export const router = createBrowserRouter(
  [
    { path: "/", element: <HomePage /> },
    { path: "/login", element: <LoginPage /> },
    { path: "/results", element: <ResultSearchPage /> },
    { path: "/results/view", element: <ResultViewPage /> },
    { path: "/results/history", element: <ResultHistoryPage /> },
    {
      path: "/admin",
      element: guard(<AdminLayout />),
      children: [
        { path: "dashboard", element: guard(<DashboardPage />) },
        { path: "academic/departments", element: guard(<DepartmentsPage />, ACADEMIC_READ) },
        { path: "academic/programs", element: guard(<ProgramsPage />, ACADEMIC_READ) },
        { path: "academic/regulations", element: guard(<RegulationsPage />, ACADEMIC_READ) },
        { path: "academic/batches", element: guard(<BatchesPage />, ACADEMIC_READ) },
        { path: "academic/semesters", element: guard(<SemestersPage />, ACADEMIC_READ) },
        { path: "academic/subjects", element: guard(<SubjectsPage />, ACADEMIC_READ) },
        { path: "academic/grading-policies", element: guard(<GradingPoliciesPage />, ACADEMIC_READ) },
        { path: "academic/curriculum-mappings", element: guard(<CurriculumMappingsPage />, ACADEMIC_READ) },
        { path: "students", element: guard(<StudentsPage />, STUDENT_READ) },
        { path: "students/import", element: guard(<StudentImportPage />, STUDENT_WRITE) },
        { path: "exams/sessions", element: guard(<ExamSessionsPage />, EXAM_READ) },
        { path: "exams/registrations", element: guard(<ExamRegistrationsPage />, EXAM_READ) },
        { path: "exams/registration-pdf", element: guard(<RegistrationPdfExportPage />, EXAM_READ) },
        { path: "exams/marks/import", element: guard(<MarkImportPage />, MARK_WRITE) },
        { path: "exams/marks", element: guard(<MarkEntriesPage />, MARK_READ) },
        { path: "results/processing", element: guard(<ResultsProcessingPage />, RESULT_READ) },
        { path: "results/publish", element: guard(<PublishWorkflowPage />, PUBLISH_WRITE) }
      ]
    }
  ],
  { basename: import.meta.env.BASE_URL }
);
