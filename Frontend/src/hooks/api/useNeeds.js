import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { api } from "../../services/api";

export function useNeeds() {
  return useQuery({
    queryKey: ["needs"],
    queryFn: async () => (await api.needs.list({ limit: 100 })).data || [],
  });
}

// Paginated variant: returns { items, pagination } and keeps the previous page
// on screen while the next one loads. Keys share the base prefix, so mutations
// that invalidate ["needs"] refresh it too.
export function useNeedsPage(params = {}) {
  return useQuery({
    queryKey: ["needs", "page", params],
    queryFn: async () => {
      const res = await api.needs.list(params);
      return { items: res.data || [], pagination: res.pagination };
    },
    placeholderData: keepPreviousData,
  });
}

export function useRecommendations(needId) {
  return useQuery({
    queryKey: ["matching", "recommendations", needId],
    queryFn: () => api.matching.getRecommendations(needId),
    enabled: !!needId,
  });
}
