import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "../../services/api";
import { SUMMARY } from "./queryTiming";

export function useOverview() {
  return useQuery({
    queryKey: ["dashboard", "overview"],
    queryFn: async () => (await api.dashboard.getOverview()).data,
    ...SUMMARY,
  });
}

// Operations metrics for the signed-in NGO. `period` is 24h, 7d or 30d.
export function useOperations(params = {}) {
  return useQuery({
    queryKey: ["dashboard", "operations", params],
    queryFn: async () => (await api.dashboard.getOperations(params)).data,
    placeholderData: keepPreviousData,
    ...SUMMARY,
  });
}
