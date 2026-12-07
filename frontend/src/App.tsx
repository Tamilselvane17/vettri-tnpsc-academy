import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AuthProvider } from "./context/AuthContext";
import { LanguageProvider } from "./context/LanguageContext";
import { AdminDashboardPage } from "./pages/AdminDashboardPage";
import { AdminDocumentsPage } from "./pages/AdminDocumentsPage";
import { AdminQuestionsPage } from "./pages/AdminQuestionsPage";
import { BookReaderPage } from "./pages/BookReaderPage";
import { DailyPracticePage } from "./pages/DailyPracticePage";
import { DigitalLibraryPage } from "./pages/DigitalLibraryPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { LandingPage } from "./pages/LandingPage";
import { LeaderboardPage } from "./pages/LeaderboardPage";
import { LoginPage } from "./pages/LoginPage";
import { MockTestsPage } from "./pages/MockTestsPage";
import { PerformanceAnalyticsPage } from "./pages/PerformanceAnalyticsPage";
import { RegisterPage } from "./pages/RegisterPage";
import { RevisionCentrePage } from "./pages/RevisionCentrePage";
import { StudentDashboardPage } from "./pages/StudentDashboardPage";
import { StudentProfilePage } from "./pages/StudentProfilePage";
import { StudyPlannerPage } from "./pages/StudyPlannerPage";
import { TestInterfacePage } from "./pages/TestInterfacePage";
import { TestResultPage } from "./pages/TestResultPage";

export const App: React.FC = () => {
  return (
    <LanguageProvider>
      <AuthProvider>
        <BrowserRouter>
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
            <Route
              path="/library"
              element={
                <ProtectedRoute allowedRoles={["student", "admin"]}>
                  <DigitalLibraryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/library/read/:docType/:docId"
              element={
                <ProtectedRoute allowedRoles={["student", "admin"]}>
                  <BookReaderPage />
                </ProtectedRoute>
              }
            />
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
        </BrowserRouter>
      </AuthProvider>
    </LanguageProvider>
  );
};

export default App;
