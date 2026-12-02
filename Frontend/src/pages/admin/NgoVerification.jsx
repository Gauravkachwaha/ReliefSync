import React, { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Badge, Button, ConfirmDialog, DataTable, EmptyState, ErrorState, KeyValue, PageHeader, Pagination, Sheet, Tabs } from "../../components/ui";
import { StatusBadge } from "../../components/domain";
import { useNgoQueuePage, useUpdateNgoVerification } from "../../hooks/api/useSuperAdmin";
import { useToast } from "../../context/ToastContext";
import { categoryLabel } from "../../utils/categories";
import { formatDateTime } from "../../utils/format";

const PAGE_SIZE = 20;
const TABS = [
  { value: "PENDING", label: "Pending" },
  { value: "VERIFIED", label: "Verified" },
  { value: "REJECTED", label: "Rejected" },
];

export default function NgoVerification() {
  const [status, setStatus] = useState("PENDING");
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch, isPlaceholderData } = useNgoQueuePage(status, { page, limit: PAGE_SIZE });
  const update = useUpdateNgoVerification();
  const toast = useToast();
  const [selectedId, setSelectedId] = useState(null);
  const [confirm, setConfirm] = useState(null); // { ngo, decision }

  const rows = data?.items || [];
  const selected = rows.find((n) => n._id === selectedId);

  const decide = async () => {
    try {
      const res = await update.mutateAsync({ ngoId: confirm.ngo._id, verificationStatus: confirm.decision });
      if (res.success) {
        toast.success(`${confirm.ngo.name} ${confirm.decision === "VERIFIED" ? "verified" : "rejected"}`);
        setSelectedId(null);
      }
    } catch (err) {
      toast.error("That did not go through", err.message);
    } finally {
      setConfirm(null);
    }
  };

  const columns = [
    {
      key: "name",
      header: "Organisation",
      cell: (n) => (
        <div>
          <div className="font-medium">{n.name}</div>
          <div className="text-xs text-ink-muted break-all">{n.email}</div>
        </div>
      ),
    },
    { key: "areas", header: "Service areas", cell: (n) => (n.serviceAreas?.length ? n.serviceAreas.join(", ") : "Not specified") },
    { key: "types", header: "Helps with", priority: 2, cell: (n) => n.supportedCategories?.map(categoryLabel).join(", ") || "—" },
    { key: "status", header: "Status", cell: (n) => <StatusBadge status={n.verificationStatus} /> },
    { key: "registered", header: "Registered", priority: 2, cell: (n) => formatDateTime(n.createdAt) },
  ];

  return (
    <div>
      <PageHeader eyebrow="NGO verification" title="Verify organisations" description="Only verified NGOs are offered cases. Open an organisation to review it before deciding." />

      <div className="mb-4">
        <Tabs label="Verification status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={TABS} />
      </div>

      {isError ? (
        <ErrorState message={error?.message || "We could not load NGOs."} onRetry={refetch} />
      ) : (
        <div className={isPlaceholderData ? "opacity-60 transition-opacity" : ""}>
          <DataTable
            caption="NGOs by verification status"
            columns={columns}
            rows={rows}
            loading={isLoading}
            getRowKey={(n) => n._id}
            onRowClick={(n) => setSelectedId(n._id)}
            empty={<EmptyState icon={ShieldCheck} title={`No ${status.toLowerCase()} NGOs`} message={status === "PENDING" ? "New registrations appear here for review." : "Nothing to show for this status."} />}
          />
          <Pagination pagination={data?.pagination} onPageChange={setPage} label="NGOs" />
        </div>
      )}

      <Sheet isOpen={Boolean(selected)} onClose={() => setSelectedId(null)} title="Organisation">
        {selected && (
          <div className="flex flex-col gap-5">
            <div>
              <h3 className="text-lg font-display">{selected.name}</h3>
              <div className="mt-2"><StatusBadge status={selected.verificationStatus} /></div>
            </div>
            <KeyValue
              items={[
                { label: "Email", value: selected.email },
                { label: "Phone", value: selected.phone, mono: true },
                { label: "Address", value: selected.address },
                { label: "Service areas", value: selected.serviceAreas?.join(", ") },
                { label: "Capacity", value: selected.capacityConfig?.maxConcurrentCases ? `${selected.capacityConfig.maxConcurrentCases} cases at once` : null },
                { label: "Response commitment", value: selected.responseSlaMinutes ? `${selected.responseSlaMinutes} minutes` : null },
                { label: "Registered", value: formatDateTime(selected.createdAt) },
              ]}
            />
            <div>
              <h4 className="eyebrow mb-1.5">Helps with</h4>
              <div className="flex flex-wrap gap-1">
                {selected.supportedCategories?.map((c) => <Badge key={c} tone="low" label={categoryLabel(c)} />)}
              </div>
            </div>
            {selected.verificationStatus === "PENDING" && (
              <div className="flex gap-2 border-t border-border pt-4">
                <Button variant="accent" onClick={() => setConfirm({ ngo: selected, decision: "VERIFIED" })}>Verify</Button>
                <Button variant="danger" onClick={() => setConfirm({ ngo: selected, decision: "REJECTED" })}>Reject</Button>
              </div>
            )}
          </div>
        )}
      </Sheet>

      <ConfirmDialog
        isOpen={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={decide}
        title={confirm?.decision === "VERIFIED" ? `Verify ${confirm?.ngo.name}?` : `Reject ${confirm?.ngo.name}?`}
        message={confirm?.decision === "VERIFIED" ? "It will start receiving case offers that match its profile." : "It will not receive any cases, and its team will see the rejection."}
        confirmLabel={confirm?.decision === "VERIFIED" ? "Verify NGO" : "Reject NGO"}
        danger={confirm?.decision === "REJECTED"}
        loading={update.isPending}
      />
    </div>
  );
}
