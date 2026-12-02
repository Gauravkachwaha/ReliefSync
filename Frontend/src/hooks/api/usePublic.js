import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "../../services/api";
import { REFERENCE } from "./queryTiming";

export function usePublicNgos() {
  return useQuery({
    queryKey: ["public", "ngos"],
    queryFn: async () => (await api.public.getNgos()).data || [],
    ...REFERENCE,
  });
}

export function useSubmitComplaint() {
  return useMutation({
    mutationFn: ({ text, locationHint, sourceType, coords }) =>
      api.public.submitComplaint(text, locationHint, sourceType, coords),
  });
}

export function useTrackComplaint() {
  return useMutation({
    mutationFn: ({ complaintId, token }) => api.public.trackComplaint(complaintId, token),
  });
}

export function useSubmitFeedback() {
  return useMutation({
    mutationFn: ({ complaintId, token, rating, comments }) =>
      api.public.submitFeedback(complaintId, token, rating, comments),
  });
}

export function useSubmitClarification() {
  return useMutation({
    mutationFn: ({ complaintId, token, additionalText, locationHint }) =>
      api.public.submitClarification(complaintId, token, additionalText, locationHint),
  });
}
