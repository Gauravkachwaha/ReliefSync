import React from "react";
import { LayoutDashboard, Inbox, Compass, Users, ClipboardCheck, FileText, Settings } from "lucide-react";
import AppShell from "./AppShell";
import { useAuth } from "../context/AuthContext";
import { useCaseOffers } from "../hooks/api/useCaseOffers";

export default function NgoAppLayout() {
  const { user } = useAuth();
  const { data: offers } = useCaseOffers("PENDING");

  const items = [
    { to: "/ngo", label: "Overview", icon: LayoutDashboard, end: true },
    { to: "/ngo/case-offers", label: "Case offers", icon: Inbox, count: offers?.length || 0 },
    { to: "/ngo/needs", label: "Needs & matching", icon: Compass },
    { to: "/ngo/volunteers", label: "Volunteers", icon: Users },
    { to: "/ngo/assignments", label: "Task allocations", icon: ClipboardCheck },
    { to: "/ngo/reports", label: "Situation reports", icon: FileText },
    { to: "/ngo/settings", label: "Settings", icon: Settings },
  ];

  return <AppShell roleLabel="NGO" eyebrow="NGO control panel" title={user?.name || "Your NGO"} items={items} />;
}
