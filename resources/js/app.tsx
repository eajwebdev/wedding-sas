import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";

const Home = lazy(() => import("./Home"));
const Landing = lazy(() => import("./Landing"));
const AuthPages = lazy(() => import("./dash/AuthPages"));
const Dashboard = lazy(() => import("./dash/Dashboard"));

const root = document.getElementById("app");
if (!root) throw new Error("Missing #app mount element");
const page = root.dataset.page ?? "home";

createRoot(root).render(
  <StrictMode>
    <Suspense fallback={null}>
      {page === "home" ? <Home /> : page === "landing" ? <Landing /> : page === "dashboard" ? <Dashboard /> : <AuthPages page={page} />}
    </Suspense>
  </StrictMode>,
);
