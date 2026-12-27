import { validateTriageProposal } from "./safetyGuards.js";

// The loop is bounded by steps, tool calls, tokens and wall-clock time. It never writes to
// the database: the caller persists the trace and decides what to do with a proposal.
// The model-facing conversation stays under the AI service's 30-message limit.
const MAX_CONVERSATION_MESSAGES = 30;

// IDs that a tool result actually contained. A proposal may only target one of these.
const OBJECT_ID_IN_TEXT = /\b[a-f\d]{24}\b/gi;

export async function runAgent({
  agent,
  input,
  ctx,
  config,
  registry,
  stepClient,
  verifyNgo,
  validateFinal = validateTriageProposal,
  now = Date.now,
}) {
  const startedAt = now();
  const tools = registry.definitionsFor(ctx.role);
  // Earlier turns of a conversation come first. The caller passes only turns it stored itself.
  const messages = [...(input.history ?? []), { role: "user", content: input.briefing }];

  const steps = [];
  const guardrailEvents = [];
  const usage = { inputTokens: 0, outputTokens: 0, modelCalls: 0 };
  let toolCallCount = 0;
  const groundedIds = new Set();

  function finish(stopReason, proposal = null) {
    return { stopReason, proposal, steps, usage, guardrailEvents };
  }

  for (let index = 0; index < config.maxSteps; index += 1) {
    if (now() - startedAt > config.timeoutMs) {
      return finish("TIMEOUT");
    }

    if (messages.length >= MAX_CONVERSATION_MESSAGES) {
      return finish("MAX_STEPS");
    }

    const stepStartedAt = now();
    let step;
    try {
      step = await stepClient({ agent, messages, tools });
    } catch {
      return finish("ERROR");
    }

    const meta = step.meta ?? {};
    usage.modelCalls += 1;
    usage.inputTokens += meta.inputTokens ?? 0;
    usage.outputTokens += meta.outputTokens ?? 0;
    steps.push({
      index,
      kind: "MODEL",
      name: meta.model ?? "",
      outcome: "OK",
      latencyMs: now() - stepStartedAt,
      inputTokens: meta.inputTokens ?? 0,
      outputTokens: meta.outputTokens ?? 0,
    });

    if (usage.inputTokens + usage.outputTokens > config.maxTokensPerRun) {
      return finish("TOKEN_BUDGET");
    }

    if (step.type === "final") {
      const verdict = await validateFinal(step.final, {
        verifyNgo,
        groundedIds,
        currentSeverity: ctx.currentSeverity ?? null,
        isEmergency: ctx.isEmergency === true,
      });
      guardrailEvents.push(...verdict.events);

      if (!verdict.proposal) {
        return finish("GUARDRAIL");
      }
      return finish("FINAL", verdict.proposal);
    }

    const calls = step.toolCalls ?? [];
    if (toolCallCount + calls.length > config.maxToolCalls) {
      return finish("MAX_TOOL_CALLS");
    }

    messages.push({
      role: "assistant",
      tool_calls: calls.map((call) => ({ id: call.id, name: call.name, arguments: call.arguments })),
    });

    for (const call of calls) {
      toolCallCount += 1;
      const toolStartedAt = now();
      const outcome = await registry.execute({
        name: call.name,
        rawArguments: call.arguments,
        ctx,
      });

      if (outcome.ok) {
        for (const match of outcome.content.matchAll(OBJECT_ID_IN_TEXT)) {
          groundedIds.add(match[0].toLowerCase());
        }
      }

      if (outcome.code === "FORBIDDEN_TOOL" || outcome.code === "UNKNOWN_TOOL") {
        guardrailEvents.push({ rule: "tool_allowlist", action: "BLOCKED_TOOL" });
      }

      steps.push({
        index,
        kind: "TOOL",
        name: call.name.slice(0, 64),
        outcome: outcome.ok ? "OK" : outcome.code === "TOOL_ERROR" ? "ERROR" : "REJECTED",
        latencyMs: now() - toolStartedAt,
      });

      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: outcome.ok ? outcome.content : JSON.stringify({ error: outcome.code }),
      });
    }
  }

  return finish("MAX_STEPS");
}
