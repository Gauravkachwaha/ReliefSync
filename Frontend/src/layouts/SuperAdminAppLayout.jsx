import React from "react";
import { BarChart3, FileText, Gauge, ShieldCheck, ShieldAlert, Siren, ScrollText } from "lucide-react";
import AppShell from "./AppShell";
import { useNgoQueue, useSpamQueue, useEscalations } from "../hooks/api/useSuperAdmin";

export default function SuperAdminAppLayout() {
  const { data: pendingNgos } = useNgoQueue("PENDING");
  const { data: spam } = useSpamQueue();
  const { data: escalations } = useEscalations("OPEN");

  const items = [
    { to: "/admin", label: "Analytics", icon: BarChart3, end: true },
    { to: "/admin/ngos", label: "NGO verification", icon: ShieldCheck, count: pendingNgos?.length || 0 },
    { to: "/admin/spam", label: "Spam review", icon: ShieldAlert, count: spam?.length || 0 },
    { to: "/admin/escalations", label: "Escalations", icon: Siren, count: escalations?.length || 0 },
    { to: "/admin/audit", label: "Audit logs", icon: ScrollText },
    { to: "/admin/ai-quality", label: "AI quality", icon: Gauge },
    { to: "/admin/sitreps", label: "Situation reports", icon: FileText },
  ];

  return <AppShell roleLabel="Super admin" eyebrow="Coordinator console" title="Platform control" items={items} />;
}
