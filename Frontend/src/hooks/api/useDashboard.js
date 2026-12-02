import { useQuery } from "@tanstack/react-query";
import { api } from "../../services/api";
import { SUMMARY } from "./queryTiming";

export function useOverview() {
  return useQuery({
    queryKey: ["dashboard", "overview"],
    queryFn: async () => (await api.dashboard.getOverview()).data,
    ...SUMMARY,
  });
}
