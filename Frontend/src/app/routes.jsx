import React, { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import RequireRole from "./RequireRole";
import PageFallback from "../components/PageFallback";

import PublicLayout from "../layouts/PublicLayout";
import Landing from "../pages/public/Landing";
const ReportComplaint = lazy(() => import("../pages/public/ReportComplaint"));
const TrackComplaint = lazy(() => import("../pages/public/TrackComplaint"));
const NgoDirectory = lazy(() => import("../pages/public/NgoDirectory"));
const Login = lazy(() => import("../pages/public/Login"));
const RegisterNgo = lazy(() => import("../pages/public/RegisterNgo"));
const ForgotPassword = lazy(() => import("../pages/public/ForgotPassword"));
const ResetPassword = lazy(() => import("../pages/public/ResetPassword"));
const VerifyEmail = lazy(() => import("../pages/public/VerifyEmail"));

const NgoAppLayout = lazy(() => import("../layouts/NgoAppLayout"));
const Overview = lazy(() => import("../pages/ngo/Overview"));
const CaseOffers = lazy(() => import("../pages/ngo/CaseOffers"));
const NeedsMatching = lazy(() => import("../pages/ngo/NeedsMatching"));
const VolunteersRoster = lazy(() => import("../pages/ngo/VolunteersRoster"));
const Assignments = lazy(() => import("../pages/ngo/Assignments"));
const Reports = lazy(() => import("../pages/ngo/Reports"));
const NgoSettings = lazy(() => import("../pages/ngo/Settings"));

const VolunteerAppLayout = lazy(() => import("../layouts/VolunteerAppLayout"));
const VolunteerHome = lazy(() => import("../pages/volunteer/Home"));
const VolunteerOffers = lazy(() => import("../pages/volunteer/Offers"));
const VolunteerTasks = lazy(() => import("../pages/volunteer/Tasks"));

const SuperAdminAppLayout = lazy(() => import("../layouts/SuperAdminAppLayout"));
const Analytics = lazy(() => import("../pages/admin/Analytics"));
const AiQuality = lazy(() => import("../pages/admin/AiQuality"));
const SituationReports = lazy(() => import("../pages/admin/SituationReports"));
const NgoVerification = lazy(() => import("../pages/admin/NgoVerification"));
const SpamQueue = lazy(() => import("../pages/admin/SpamQueue"));
const Escalations = lazy(() => import("../pages/admin/Escalations"));
const AuditLogs = lazy(() => import("../pages/admin/AuditLogs"));

export default function AppRoutes() {
  return (
    <Suspense fallback={<PageFallback />}>
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Landing />} />
        <Route path="/report" element={<ReportComplaint />} />
        <Route path="/track" element={<TrackComplaint />} />
        <Route path="/ngos" element={<NgoDirectory />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register-ngo" element={<RegisterNgo />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
      </Route>

      <Route element={<RequireRole roles={["admin", "coordinator"]} />}>
        <Route element={<NgoAppLayout />}>
          <Route path="/ngo" element={<Overview />} />
          <Route path="/ngo/case-offers" element={<CaseOffers />} />
          <Route path="/ngo/needs" element={<NeedsMatching />} />
          <Route path="/ngo/volunteers" element={<VolunteersRoster />} />
          <Route path="/ngo/assignments" element={<Assignments />} />
          <Route path="/ngo/reports" element={<Reports />} />
          <Route path="/ngo/settings" element={<NgoSettings />} />
        </Route>
      </Route>

      <Route element={<RequireRole role="volunteer" />}>
        <Route element={<VolunteerAppLayout />}>
          <Route path="/volunteer" element={<VolunteerHome />} />
          <Route path="/volunteer/offers" element={<VolunteerOffers />} />
          <Route path="/volunteer/tasks" element={<VolunteerTasks />} />
        </Route>
      </Route>

      <Route element={<RequireRole role="super_admin" />}>
        <Route element={<SuperAdminAppLayout />}>
          <Route path="/admin" element={<Analytics />} />
          <Route path="/admin/ngos" element={<NgoVerification />} />
          <Route path="/admin/spam" element={<SpamQueue />} />
          <Route path="/admin/escalations" element={<Escalations />} />
          <Route path="/admin/audit" element={<AuditLogs />} />
          <Route path="/admin/ai-quality" element={<AiQuality />} />
          <Route path="/admin/sitreps" element={<SituationReports />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
  );
}
