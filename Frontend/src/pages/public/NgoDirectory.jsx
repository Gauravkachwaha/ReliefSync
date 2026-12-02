import React, { useMemo, useState } from "react";
import { Building2 } from "lucide-react";
import { Badge, DataTable, EmptyState, ErrorState, FilterBar, PageHeader, Button, Select } from "../../components/ui";
import { usePublicNgos } from "../../hooks/api/usePublic";
import { CATEGORIES, categoryLabel } from "../../utils/categories";

export default function NgoDirectory() {
  const { data, isLoading, isError, error, refetch } = usePublicNgos();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return [...(data || [])]
      .filter((ngo) => {
        const matchesSearch = !term || ngo.name?.toLowerCase().includes(term) || ngo.serviceAreas?.some((area) => area.toLowerCase().includes(term));
        const matchesCategory = !category || ngo.supportedCategories?.includes(category);
        return matchesSearch && matchesCategory;
      })
      .sort((a, b) => (b.impactScore || 0) - (a.impactScore || 0) || String(a.name).localeCompare(String(b.name)));
  }, [data, search, category]);

  const filtersActive = Boolean(search || category);
  const clear = () => {
    setSearch("");
    setCategory("");
  };

  const columns = [
    {
      key: "name",
      header: "NGO",
      cell: (ngo) => (
        <div>
          <div className="font-medium text-ink">{ngo.name}</div>
          <div className="text-xs text-ink-muted break-all">{ngo.email}</div>
          {ngo.phone && <div className="text-xs text-ink-muted font-mono">{ngo.phone}</div>}
        </div>
      ),
    },
    {
      key: "areas",
      header: "Service areas",
      cell: (ngo) => (ngo.serviceAreas?.length ? ngo.serviceAreas.join(", ") : "Not specified"),
    },
    {
      key: "sectors",
      header: "Helps with",
      priority: 2,
      cell: (ngo) => (
        <div className="flex flex-wrap gap-1">
          {ngo.supportedCategories?.map((c) => (
            <Badge key={c} tone="low" label={categoryLabel(c)} />
          ))}
        </div>
      ),
    },
    { key: "resolved", header: "Resolved", align: "right", cell: (ngo) => <span className="tabular">{ngo.resolvedCasesCount || 0}</span> },
    { key: "sla", header: "Response commitment", align: "right", priority: 2, cell: (ngo) => (ngo.responseSlaMinutes ? <span className="tabular">{ngo.responseSlaMinutes} min</span> : "—") },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
      <PageHeader
        eyebrow="Partner NGOs"
        title="Verified NGOs"
        description="Every organisation here has been verified by the platform team before it can receive reports. Ordered by their impact index, then name."
      />

      {isError ? (
        <ErrorState message={error?.message} onRetry={refetch} />
      ) : (
        <>
          <FilterBar search={{ value: search, onChange: setSearch, placeholder: "Search by name or area" }} active={filtersActive} onClear={clear}>
            <Select aria-label="Filter by type of help" value={category} onChange={(event) => setCategory(event.target.value)} className="sm:w-56">
              <option value="">All types of help</option>
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </FilterBar>

          <DataTable
            caption="Verified NGOs"
            columns={columns}
            rows={rows}
            loading={isLoading}
            getRowKey={(ngo) => ngo._id}
            empty={
              <EmptyState
                icon={Building2}
                title={filtersActive ? "No NGOs match these filters" : "No verified NGOs yet"}
                message={filtersActive ? "Try a different search or type of help." : "Organisations appear here once the platform team has verified them."}
                action={filtersActive ? <Button variant="secondary" size="sm" onClick={clear}>Clear filters</Button> : null}
              />
            }
          />
        </>
      )}
    </div>
  );
}
