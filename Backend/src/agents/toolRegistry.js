import { z } from "zod";

import escalationRepository from "../repositories/escalationRepository.js";
import ngoRepository from "../repositories/ngoRepository.js";
import complaintRepository from "../repositories/complaintRepository.js";
import { allowedCategories } from "../services/complaintClassificationPolicyService.js";
import { serializeToolResult } from "./toolResultSerializer.js";

const OBJECT_ID = z.string().regex(/^[a-f\d]{24}$/i);

// Every tool is read-only. Tenancy comes from the server-side ctx, never from model arguments,
// and the argument schemas are strict, so a model cannot pass its own ngoId or role.
const SUPER_ADMIN = "super_admin";

const DEFAULT_TOOLS = [
  {
    name: "get_escalation_case",
    description: "Read one open escalation with the complaint's category, severity and status. No citizen text.",
    roles: [SUPER_ADMIN],
    readOnly: true,
    args: z.strictObject({ escalationId: OBJECT_ID }),
    async handler(_ctx, { escalationId }) {
      const escalation = await escalationRepository.findByIdForTriage(escalationId);
      if (!escalation) {
        return { found: false };
      }

      const complaint = await complaintRepository.findById(escalation.complaintId);

      return {
        found: true,
        escalation: {
          id: String(escalation._id),
          reason: escalation.reason,
          priority: escalation.priority,
          status: escalation.status,
        },
        complaint: complaint
          ? {
              id: String(complaint._id),
              category: complaint.category,
              severity: complaint.severity,
              status: complaint.status,
            }
          : null,
      };
    },
  },
  {
    name: "list_verified_ngos",
    description: "List VERIFIED NGOs that support a category. Only these are eligible for routing.",
    roles: [SUPER_ADMIN],
    readOnly: true,
    args: z.strictObject({ category: z.enum(allowedCategories) }),
    async handler(_ctx, { category }) {
      const ngos = await ngoRepository.findVerifiedByCategory(category);

      return {
        ngos: ngos.slice(0, 20).map((ngo) => ({ id: String(ngo._id), name: ngo.name })),
      };
    },
  },
];

function toDefinition(tool) {
  const { $schema: _ignored, ...parameters } = z.toJSONSchema(tool.args);

  return {
    type: "function",
    function: { name: tool.name, description: tool.description, parameters },
  };
}

export function createToolRegistry(tools = DEFAULT_TOOLS) {
  for (const tool of tools) {
    if (tool.readOnly !== true) {
      throw new Error(`Tool ${tool.name} must be read-only`);
    }
  }

  const byName = new Map(tools.map((tool) => [tool.name, tool]));

  return {
    definitionsFor(role) {
      return tools.filter((tool) => tool.roles.includes(role)).map(toDefinition);
    },

    // Returns { ok, content } where content is what goes back to the model.
    async execute({ name, rawArguments, ctx }) {
      const tool = byName.get(name);
      if (!tool) {
        return { ok: false, code: "UNKNOWN_TOOL" };
      }

      if (!tool.roles.includes(ctx.role)) {
        return { ok: false, code: "FORBIDDEN_TOOL" };
      }

      let parsed;
      try {
        parsed = tool.args.safeParse(JSON.parse(rawArguments ?? "{}"));
      } catch {
        return { ok: false, code: "INVALID_ARGUMENTS" };
      }

      if (!parsed.success) {
        return { ok: false, code: "INVALID_ARGUMENTS" };
      }

      try {
        const result = await tool.handler(ctx, parsed.data);
        return { ok: true, content: serializeToolResult(result) };
      } catch {
        return { ok: false, code: "TOOL_ERROR" };
      }
    },
  };
}

export const defaultToolRegistry = createToolRegistry();
