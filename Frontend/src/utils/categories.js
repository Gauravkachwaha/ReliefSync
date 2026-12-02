// Complaint/NGO categories (must match Backend/src/utils or models enums).
export const CATEGORIES = [
  { value: "MEDICAL_SUPPORT", label: "Medical support" },
  { value: "FOOD_RELIEF", label: "Food and water relief" },
  { value: "SHELTER_SUPPORT", label: "Shelter support" },
  { value: "DISASTER_RELIEF", label: "Disaster relief" },
  { value: "WOMEN_CHILD_SAFETY", label: "Women and child safety" },
  { value: "CIVIC_GRIEVANCE", label: "Civic grievance" },
  { value: "GENERAL_SUPPORT", label: "General support" },
];

export const categoryLabel = (value) => CATEGORIES.find((c) => c.value === value)?.label || String(value || "").replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
