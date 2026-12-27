import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { api } from "../../services/api";
import { LIVE_QUEUE, SUMMARY } from "./queryTiming";

export function useNgoQueue(status = "PENDING") {
  return useQuery({
    queryKey: ["superAdmin", "ngos", status],
    queryFn: async () => (await api.superAdmin.getNgoVerificationQueue(status, { limit: 100 })).data || [],
    ...LIVE_QUEUE,
  });
}

export function useUpdateNgoVerification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ngoId, verificationStatus }) =>
      api.superAdmin.updateNgoVerification(ngoId, verificationStatus),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["superAdmin", "ngos"] });
      qc.invalidateQueries({ queryKey: ["superAdmin", "analytics"] });
    },
  });
}

export function useSpamQueue() {
  return useQuery({
    queryKey: ["superAdmin", "spam"],
    queryFn: async () => (await api.superAdmin.getSpamReviewQueue({ limit: 100 })).data || [],
    ...LIVE_QUEUE,
  });
}

export function useResolveSpam() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ complaintId, decision }) => api.superAdmin.resolveSpamReview(complaintId, decision),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["superAdmin", "spam"] });
      qc.invalidateQueries({ queryKey: ["superAdmin", "analytics"] });
    },
  });
}

export function useEscalations(status = "OPEN") {
  return useQuery({
    queryKey: ["superAdmin", "escalations", status],
    queryFn: async () => (await api.superAdmin.getEscalations(status, { limit: 100 })).data || [],
    ...LIVE_QUEUE,
  });
}

export function useResolveEscalation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ escalationId, resolvedNote }) =>
      api.superAdmin.resolveEscalation(escalationId, resolvedNote),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["superAdmin", "escalations"] }),
  });
}

export function useAuditLogs() {
  return useQuery({
    queryKey: ["superAdmin", "auditLogs"],
    queryFn: async () => (await api.superAdmin.getAuditLogs()).data,
  });
}

// Platform-wide (or one-NGO) operations metrics.
export function useAdminOperations(params = {}) {
  return useQuery({
    queryKey: ["superAdmin", "operations", params],
    queryFn: async () => (await api.superAdmin.getOperations(params)).data,
    placeholderData: keepPreviousData,
    ...SUMMARY,
  });
}

// Queue depth, AI latency and 5xx rate; polled because it is only useful when current.
export function useSystemHealth() {
  return useQuery({
    queryKey: ["superAdmin", "systemHealth"],
    queryFn: async () => (await api.superAdmin.getSystemHealth()).data,
    ...LIVE_QUEUE,
  });
}

export function useAnalytics() {
  return useQuery({
    queryKey: ["superAdmin", "analytics"],
    queryFn: async () => (await api.superAdmin.getAnalytics()).data,
    ...SUMMARY,
  });
}

// Paginated super-admin lists: { items, pagination }, previous page kept while loading.
const pagedQuery = (key, fetcher) => ({
  queryKey: ["superAdmin", ...key],
  queryFn: async () => {
    const res = await fetcher();
    return { items: res.data || [], pagination: res.pagination };
  },
  placeholderData: keepPreviousData,
});

export function useNgoQueuePage(status = "PENDING", params = {}) {
  return useQuery(pagedQuery(["ngos", "page", status, params], () => api.superAdmin.getNgoVerificationQueue(status, params)));
}

export function useSpamQueuePage(params = {}) {
  return useQuery(pagedQuery(["spam", "page", params], () => api.superAdmin.getSpamReviewQueue(params)));
}

export function useCorrectClassification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ complaintId, ...body }) => api.superAdmin.correctClassification(complaintId, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["superAdmin", "escalations"] }),
  });
}

export function useEscalationsPage(status = "OPEN", params = {}) {
  return useQuery(pagedQuery(["escalations", "page", status, params], () => api.superAdmin.getEscalations(status, params)));
}

// Audit logs keep their { notifications, agentRuns } shape; pagination is per source.
export function useAuditLogsPage(params = {}) {
  return useQuery({
    queryKey: ["superAdmin", "audit", params],
    queryFn: async () => {
      const res = await api.superAdmin.getAuditLogs(params);
      return { ...(res.data || { notifications: [], agentRuns: [] }), pagination: res.pagination };
    },
    placeholderData: keepPreviousData,
  });
}
