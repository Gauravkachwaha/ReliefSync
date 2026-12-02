import React from "react";
import { Home, Inbox, ClipboardList } from "lucide-react";
import AppShell from "./AppShell";
import { useAuth } from "../context/AuthContext";
import { useMyVolunteerOffers } from "../hooks/api/useVolunteerOffers";

export default function VolunteerAppLayout() {
  const { user } = useAuth();
  const { data: offers } = useMyVolunteerOffers("PENDING");

  const items = [
    { to: "/volunteer", label: "Home", icon: Home, end: true },
    { to: "/volunteer/offers", label: "Case offers", shortLabel: "Offers", icon: Inbox, count: offers?.length || 0 },
    { to: "/volunteer/tasks", label: "Active tasks", shortLabel: "Tasks", icon: ClipboardList },
  ];

  return <AppShell roleLabel="Volunteer" eyebrow="Volunteer portal" title={user?.name || "Responder"} items={items} bottomTabs />;
}
