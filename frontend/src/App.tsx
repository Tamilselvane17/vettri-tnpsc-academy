import React, { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AuthProvider } from "./context/AuthContext";
import { LanguageProvider } from "./context/LanguageContext";
import { LandingPage } from "./pages/LandingPage";

const AdminDashboardPage = lazy(() =>
  import("./pages/AdminDashboardPage").then((m) => ({ default: m.AdminDashboardPage })),
);
const AdminDocumentsPage = lazy(() =>
  import("./pages/AdminDocumentsPage").then((m) => ({ default: m.AdminDocumentsPage })),
);
const AdminQuestionsPage = lazy(() =>
  import("./pages/AdminQuestionsPage").then((m) => ({ default: m.AdminQuestionsPage })),
);
const DailyPracticePage = lazy(() =>
  import("./pages/DailyPracticePage").then((m) => ({ default: m.DailyPracticePage })),
);
const ForgotPasswordPage = lazy(() =>
  import("./pages/ForgotPasswordPage").then((m) => ({ default: m.ForgotPasswordPage })),
);
const ImportantPdfsPage = lazy(() =>
  import("./pages/ImportantPdfsPage").then((m) => ({ default: m.ImportantPdfsPage })),
);
const LeaderboardPage = lazy(() =>
  import("./pages/LeaderboardPage").then((m) => ({ default: m.LeaderboardPage })),
);
const LoginPage = lazy(() => import("./pages/LoginPage").then((m) => ({ default: m.LoginPage })));
const MockTestsPage = lazy(() =>
  import("./pages/MockTestsPage").then((m) => ({ default: m.MockTestsPage })),
);
const PerformanceAnalyticsPage = lazy(() =>
  import("./pages/PerformanceAnalyticsPage").then((m) => ({
    default: m.PerformanceAnalyticsPage,
  })),
);
const RegisterPage = lazy(() =>
  import("./pages/RegisterPage").then((m) => ({ default: m.RegisterPage })),
);
const RevisionCentrePage = lazy(() =>
  import("./pages/RevisionCentrePage").then((m) => ({ default: m.RevisionCentrePage })),
);
const StudentDashboardPage = lazy(() =>
  import("./pages/StudentDashboardPage").then((m) => ({ default: m.StudentDashboardPage })),
);
const StudentProfilePage = lazy(() =>
  import("./pages/StudentProfilePage").then((m) => ({ default: m.StudentProfilePage })),
);
const StudyPlannerPage = lazy(() =>
  import("./pages/StudyPlannerPage").then((m) => ({ default: m.StudyPlannerPage })),
);
const TestInterfacePage = lazy(() =>
  import("./pages/TestInterfacePage").then((m) => ({ default: m.TestInterfacePage })),
);
const TestResultPage = lazy(() =>
  import("./pages/TestResultPage").then((m) => ({ default: m.TestResultPage })),
);

const RouteFallback: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6] text-[#0F2342]">
    <div className="flex items-center gap-3 text-sm font-medium">
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-teal-600 border-t-transparent" />
      <span>ஏற்றுகிறது...</span>
    </div>
  </div>
);

export const App: React.FC = () => {
  return (
    <LanguageProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />

              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute allowedRoles={["student", "admin"]}>
                    <StudentDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/library/*" element={<Navigate to="/practice" replace />} />
              <Route
                path="/practice"
                element={
                  <ProtectedRoute allowedRoles={["student", "admin"]}>
                    <DailyPracticePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/mock-tests"
                element={
                  <ProtectedRoute allowedRoles={["student", "admin"]}>
                    <MockTestsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/test/:testId"
                element={
                  <ProtectedRoute allowedRoles={["student", "admin"]}>
                    <TestInterfacePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/results/:attemptId"
                element={
                  <ProtectedRoute allowedRoles={["student", "admin"]}>
                    <TestResultPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/analytics"
                element={
                  <ProtectedRoute allowedRoles={["student", "admin"]}>
                    <PerformanceAnalyticsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/revision"
                element={
                  <ProtectedRoute allowedRoles={["student", "admin"]}>
                    <RevisionCentrePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/planner"
                element={
                  <ProtectedRoute allowedRoles={["student", "admin"]}>
                    <StudyPlannerPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/leaderboard"
                element={
                  <ProtectedRoute allowedRoles={["student", "admin"]}>
                    <LeaderboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/important-pdfs"
                element={
                  <ProtectedRoute allowedRoles={["student", "admin"]}>
                    <ImportantPdfsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute allowedRoles={["student", "admin"]}>
                    <StudentProfilePage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/admin/dashboard"
                element={
                  <ProtectedRoute allowedRoles={["admin"]}>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/documents"
                element={
                  <ProtectedRoute allowedRoles={["admin"]}>
                    <AdminDocumentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/questions"
                element={
                  <ProtectedRoute allowedRoles={["admin"]}>
                    <AdminQuestionsPage />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </LanguageProvider>
  );
};

export default App;
