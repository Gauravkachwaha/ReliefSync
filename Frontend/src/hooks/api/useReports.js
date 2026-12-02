import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { api } from "../../services/api";

export function useReports() {
  return useQuery({
    queryKey: ["reports"],
    queryFn: async () => (await api.reports.list({ limit: 100 })).data || [],
  });
}

// Paginated variant: returns { items, pagination } and keeps the previous page
// on screen while the next one loads. Keys share the base prefix, so mutations
// that invalidate ["reports"] refresh it too.
export function useReportsPage(params = {}) {
  return useQuery({
    queryKey: ["reports", "page", params],
    queryFn: async () => {
      const res = await api.reports.list(params);
      return { items: res.data || [], pagination: res.pagination };
    },
    placeholderData: keepPreviousData,
  });
}

export function useReport(id) {
  return useQuery({
    queryKey: ["reports", id],
    queryFn: async () => (await api.reports.getById(id)).data,
    enabled: !!id,
  });
}

export function useSubmitTextReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ title, content }) => api.reports.submitText(title, content),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["reports"] }),
  });
}

export function useSubmitPdfReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ title, file }) => api.reports.submitPdf(title, file),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["reports"] }),
  });
}
