import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../services/api";

// Reports are written once a day, so a short cache is enough.
export function useSituationReports(page = 1) {
  return useQuery({
    queryKey: ["superAdmin", "sitreps", page],
    queryFn: async () => {
      const res = await api.superAdmin.getSituationReports(page);
      return { items: res.data || [], pagination: res.pagination };
    },
    staleTime: 60 * 1000,
  });
}

export function useSituationReport(id) {
  return useQuery({
    queryKey: ["superAdmin", "sitreps", "detail", id],
    queryFn: async () => (await api.superAdmin.getSituationReport(id)).data,
    enabled: Boolean(id),
    staleTime: 60 * 1000,
  });
}

// Returns { status: "QUEUED" | "EXISTS", data } and refreshes the list once it succeeds.
export function useGenerateSituationReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.superAdmin.generateSituationReport(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["superAdmin", "sitreps"] });
    },
  });
}
