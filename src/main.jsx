import React, { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import "./styles/variables.css";
import "./index.css";

import { AuthProvider } from "./context/AuthContext.jsx";
import AuthModal from "./components/auth/AuthModal.jsx";
import ProtectedRoute from "./components/auth/ProtectedRoute.jsx";
import { SocketBanner } from "./components/common/SocketBanner.jsx";
import RouteMeta from "./components/common/RouteMeta.jsx";
import ErrorBoundary from "./components/common/ErrorBoundary.jsx";
import NotFound from "./pages/NotFound.jsx";
import LandingPage from "./pages/LandingPage.jsx";
import { Spinner } from "./components/common/Spinner.jsx";

// Student-critical path: eager imports — zero Suspense/Promise overhead on navigation
import Join         from "./pages/Join.jsx";
import StudentLobby from "./pages/StudentLobby.jsx";
import GameController from "./pages/GameController.jsx";

// Wraps lazy() so a stale-deployment chunk-load failure triggers a hard reload
// instead of leaving a blank screen. Happens when Vercel re-hashes chunks after
// a new deploy while the user still has the old HTML cached.
function lazyWithReload(fn) {
  return lazy(() =>
    fn().catch((err) => {
      if (!sessionStorage.getItem("chunk_reload")) {
        sessionStorage.setItem("chunk_reload", "1");
        window.location.reload();
      }
      throw err;
    })
  );
}

const GhostMode          = lazyWithReload(() => import("./pages/GhostMode.jsx"));
const StudentAuth        = lazyWithReload(() => import("./pages/StudentAuth.jsx"));
const StudentHistory     = lazyWithReload(() => import("./pages/StudentHistory.jsx"));
const Host               = lazyWithReload(() => import("./pages/Host.jsx"));
const EditQuiz           = lazyWithReload(() => import("./pages/EditQuiz.jsx"));
const GameRoom           = lazyWithReload(() => import("./pages/GameRoom.jsx"));
const HostGame           = lazyWithReload(() => import("./pages/HostGame.jsx"));
const Podium             = lazyWithReload(() => import("./pages/Podium.jsx"));
const Reports            = lazyWithReload(() => import("./pages/Reports.jsx"));
const PublicBank         = lazyWithReload(() => import("./pages/PublicBank.jsx"));
const StudentAssignment  = lazyWithReload(() => import("./pages/StudentAssignment.jsx"));
const AssignmentsPage    = lazyWithReload(() => import("./pages/AssignmentsPage.jsx"));
const ResetPassword      = lazyWithReload(() => import("./pages/ResetPassword.jsx"));

sessionStorage.removeItem("chunk_reload");

const googleFontsLink = document.getElementById("google-fonts-css");
if (googleFontsLink && googleFontsLink.rel !== "stylesheet") {
  googleFontsLink.rel = "stylesheet";
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <RouteMeta />
          <a href="#main-content" className="skip-link">Saltar al contenido</a>
          <Suspense fallback={<Spinner />}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/join" element={<Join />} />
              <Route path="/ghost" element={<GhostMode />} />
              <Route path="/host" element={<ProtectedRoute><Host /></ProtectedRoute>} />
              <Route path="/student/lobby/:pin" element={<StudentLobby />} />
              <Route path="/edit/:id" element={<ProtectedRoute><EditQuiz /></ProtectedRoute>} />
              <Route path="/room/:id" element={<ProtectedRoute><GameRoom /></ProtectedRoute>} />
              <Route path="/host-game/:roomCode" element={<ProtectedRoute><HostGame /></ProtectedRoute>} />
              <Route path="/game/:pin" element={<GameController />} />
              <Route path="/podium/:roomCode" element={<ProtectedRoute><Podium /></ProtectedRoute>} />
              <Route path="/reports/:roomCode" element={<ProtectedRoute><Reports /></ProtectedRoute>} />
              <Route path="/asignacion/:token" element={<StudentAssignment />} />
              <Route path="/tareas" element={<ProtectedRoute><AssignmentsPage /></ProtectedRoute>} />
              <Route path="/banco" element={<PublicBank />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/student-login" element={<StudentAuth />} />
              <Route path="/student-history" element={<StudentHistory />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
          <AuthModal />
          <SocketBanner />
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  </React.StrictMode>
);