import React, { useState } from "react";
import { LayoutDashboard, Inbox, Compass, Users, ClipboardCheck, FileText, MessageSquare, Settings } from "lucide-react";
import AppShell from "./AppShell";
import { Button } from "../components/ui";
import { AssistantDrawer } from "../components/domain/AssistantDrawer";
import { useAuth } from "../context/authState";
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

  const [assistantOpen, setAssistantOpen] = useState(false);

  return (
    <>
      <AppShell roleLabel="NGO" eyebrow="NGO control panel" title={user?.name || "Your NGO"} items={items} />
      <Button variant="primary" className="fixed bottom-4 right-4 z-40 shadow-md" onClick={() => setAssistantOpen(true)}>
        <MessageSquare size={16} aria-hidden="true" /> Assistant
      </Button>
      <AssistantDrawer isOpen={assistantOpen} onClose={() => setAssistantOpen(false)} />
    </>
  );
}
