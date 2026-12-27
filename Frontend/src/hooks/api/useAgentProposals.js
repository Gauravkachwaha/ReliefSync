import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../services/api";
import { LIVE_QUEUE } from "./queryTiming";

// The triage proposal for one escalation, with the agent flag and the newest proposal first.
export function useAgentProposals(escalationId) {
  return useQuery({
    queryKey: ["superAdmin", "escalations", escalationId, "agentProposals"],
    queryFn: async () => (await api.superAdmin.getAgentProposals(escalationId)).data,
    enabled: Boolean(escalationId),
    ...LIVE_QUEUE,
  });
}

export function useRunAgentTriage(escalationId) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.superAdmin.runAgentTriage(escalationId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["superAdmin", "escalations", escalationId, "agentProposals"] }),
  });
}

export function useDecideAgentProposal(escalationId) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ proposalId, decision, note }) => api.superAdmin.decideAgentProposal(escalationId, proposalId, decision, note),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["superAdmin", "escalations", escalationId, "agentProposals"] });
      qc.invalidateQueries({ queryKey: ["superAdmin", "escalations"] });
    },
  });
}
