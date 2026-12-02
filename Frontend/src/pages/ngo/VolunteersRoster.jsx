import React, { useEffect, useState } from "react";
import { UserPlus, Users } from "lucide-react";
import { Badge, Button, DataTable, EmptyState, ErrorState, FieldGroup, FilterBar, Input, InlineAlert, PageHeader, Pagination, PasswordInput, Select, Sheet } from "../../components/ui";
import { useVolunteersPage, useCreateVolunteer, useCreateVolunteerAccount } from "../../hooks/api/useVolunteers";
import { useToast } from "../../context/ToastContext";
import { getFieldErrors } from "../../services/api";

const PAGE_SIZE = 20;
const AVAILABILITY = [
  { value: "available", label: "Available" },
  { value: "busy", label: "Busy" },
  { value: "on_assignment", label: "On assignment" },
  { value: "offline", label: "Offline" },
];
const emptyForm = { name: "", email: "", phone: "", location: "", preferredAreas: "", skills: "", maxActiveAssignments: 3, reliabilityScore: 50, password: "" };
const list = (value) => value.split(",").map((s) => s.trim()).filter(Boolean);

// Debounce so typing in the search box does not fire a request per keystroke.
function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

export default function VolunteersRoster() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [availability, setAvailability] = useState("");
  const q = useDebounced(search.trim());

  const { data, isLoading, isError, error, refetch, isPlaceholderData } = useVolunteersPage({ page, limit: PAGE_SIZE, availability, q });
  const createVolunteer = useCreateVolunteer();
  const createAccount = useCreateVolunteerAccount();
  const toast = useToast();

  const [sheetOpen, setSheetOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }));
  const filtersActive = Boolean(search || availability);
  const resetFilters = () => {
    setSearch("");
    setAvailability("");
    setPage(1);
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setFormError("");
    try {
      const res = await createVolunteer.mutateAsync({
        name: form.name,
        email: form.email,
        phone: form.phone,
        location: form.location,
        preferredAreas: list(form.preferredAreas),
        skills: list(form.skills),
        maxActiveAssignments: Number(form.maxActiveAssignments),
        reliabilityScore: Number(form.reliabilityScore),
      });
      if (res.success && form.password) {
        await createAccount.mutateAsync({ id: res.data._id, password: form.password });
      }
      toast.success(`${form.name} added`, form.password ? "They can now log in." : "They are on your roster.");
      setSheetOpen(false);
      setForm(emptyForm);
    } catch (err) {
      const errors = getFieldErrors(err);
      setFieldErrors(errors);
      setFormError(Object.keys(errors).length ? "Please fix the highlighted fields." : err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const columns = [
    {
      key: "name",
      header: "Volunteer",
      cell: (v) => (
        <div>
          <div className="font-medium">{v.name}</div>
          <div className="text-xs text-ink-muted break-all">{v.email}</div>
        </div>
      ),
    },
    { key: "availability", header: "Status", cell: (v) => <Badge status={v.availability} /> },
    { key: "location", header: "Location", priority: 2, cell: (v) => v.location },
    { key: "skills", header: "Skills", priority: 2, cell: (v) => (v.skills?.length ? v.skills.join(", ") : "—") },
    { key: "workload", header: "Workload", align: "right", cell: (v) => <span className="tabular">{v.currentActiveAssignments ?? 0} / {v.maxActiveAssignments}</span> },
    { key: "reliability", header: "Reliability", align: "right", priority: 2, cell: (v) => <span className="tabular">{v.reliabilityScore}</span> },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Volunteers"
        title="Your volunteer roster"
        description="Field responders who can be offered and assigned cases."
        actions={
          <Button variant="accent" onClick={() => setSheetOpen(true)}>
            <UserPlus size={16} aria-hidden="true" /> Register volunteer
          </Button>
        }
      />

      <FilterBar
        search={{ value: search, onChange: (v) => { setSearch(v); setPage(1); }, placeholder: "Search by name, email or skill" }}
        active={filtersActive}
        onClear={resetFilters}
      >
        <Select aria-label="Filter by availability" value={availability} onChange={(e) => { setAvailability(e.target.value); setPage(1); }} className="sm:w-48">
          <option value="">Any availability</option>
          {AVAILABILITY.map((a) => (
            <option key={a.value} value={a.value}>{a.label}</option>
          ))}
        </Select>
      </FilterBar>

      {isError ? (
        <ErrorState message={error?.message || "We could not load volunteers."} onRetry={refetch} />
      ) : (
        <div className={isPlaceholderData ? "opacity-60 transition-opacity" : ""}>
          <DataTable
            caption="Volunteers"
            columns={columns}
            rows={data?.items || []}
            loading={isLoading}
            getRowKey={(v) => v._id}
            empty={
              <EmptyState
                icon={Users}
                title={filtersActive ? "No volunteers match these filters" : "No volunteers yet"}
                message={filtersActive ? "Try a different search or availability." : "Register your first volunteer so they can receive case offers."}
                action={filtersActive ? <Button variant="secondary" size="sm" onClick={resetFilters}>Clear filters</Button> : null}
              />
            }
          />
          <Pagination pagination={data?.pagination} onPageChange={setPage} label="volunteers" />
        </div>
      )}

      <Sheet isOpen={sheetOpen} onClose={() => setSheetOpen(false)} title="Register volunteer">
        <form onSubmit={handleCreate} className="flex flex-col gap-4">
          {formError && <InlineAlert tone="error" title="Could not register">{formError}</InlineAlert>}
          <FieldGroup label="Name" error={fieldErrors.name}><Input required value={form.name} onChange={set("name")} /></FieldGroup>
          <FieldGroup label="Email" error={fieldErrors.email}><Input type="email" required value={form.email} onChange={set("email")} /></FieldGroup>
          <FieldGroup label="Phone" error={fieldErrors.phone}><Input type="tel" required value={form.phone} onChange={set("phone")} /></FieldGroup>
          <FieldGroup label="Location" error={fieldErrors.location}><Input required value={form.location} onChange={set("location")} /></FieldGroup>
          <FieldGroup label="Preferred sectors" hint="Separate with commas, e.g. Sector 4, Sector 7." error={fieldErrors.preferredAreas}>
            <Input value={form.preferredAreas} onChange={set("preferredAreas")} />
          </FieldGroup>
          <FieldGroup label="Skills" hint="Separate with commas, e.g. First aid, Search and rescue." error={fieldErrors.skills}>
            <Input value={form.skills} onChange={set("skills")} />
          </FieldGroup>
          <div className="grid grid-cols-2 gap-4">
            <FieldGroup label="Max tasks at once" error={fieldErrors.maxActiveAssignments}><Input type="number" min={1} max={20} value={form.maxActiveAssignments} onChange={set("maxActiveAssignments")} /></FieldGroup>
            <FieldGroup label="Starting reliability" error={fieldErrors.reliabilityScore}><Input type="number" min={0} max={100} value={form.reliabilityScore} onChange={set("reliabilityScore")} /></FieldGroup>
          </div>
          <FieldGroup label="Login password (optional)" hint="Leave blank to add them without a login for now.">
            <PasswordInput autoComplete="new-password" value={form.password} onChange={set("password")} />
          </FieldGroup>
          <Button type="submit" variant="accent" loading={submitting}>Register volunteer</Button>
        </form>
      </Sheet>
    </div>
  );
}
