import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { api } from "../../services/api";

export function useVolunteers() {
  return useQuery({
    queryKey: ["volunteers"],
    queryFn: async () => (await api.volunteers.list({ limit: 100 })).data || [],
  });
}

// Paginated variant: returns { items, pagination } and keeps the previous page
// on screen while the next one loads. Keys share the base prefix, so mutations
// that invalidate ["volunteers"] refresh it too.
export function useVolunteersPage(params = {}) {
  return useQuery({
    queryKey: ["volunteers", "page", params],
    queryFn: async () => {
      const res = await api.volunteers.list(params);
      return { items: res.data || [], pagination: res.pagination };
    },
    placeholderData: keepPreviousData,
  });
}

export function useCreateVolunteer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (volunteerData) => api.volunteers.create(volunteerData),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["volunteers"] }),
  });
}

export function useCreateVolunteerAccount() {
  return useMutation({
    mutationFn: ({ id, password }) => api.volunteers.createLoginAccount(id, password),
  });
}

export function useMyProfile() {
  return useQuery({
    queryKey: ["volunteers", "me"],
    queryFn: async () => (await api.volunteers.getMyProfile()).data,
  });
}

export function useUpdateMyAvailability() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (availability) => api.volunteers.updateMyAvailability(availability),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["volunteers", "me"] }),
  });
}

export function useUpdateMyNotificationPreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sms) => api.volunteers.updateMyNotificationPreferences(sms),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["volunteers", "me"] }),
  });
}
