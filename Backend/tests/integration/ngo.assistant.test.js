import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApp } from "../../src/app.js";
import AgentRun from "../../src/models/AgentRun.js";
import AssistantConversation from "../../src/models/AssistantConversation.js";
import aiService from "../../src/services/aiService.js";
import { authHeader, createComplaint, createNgoMember } from "../support/factories.js";
import { createScriptedAgentClient } from "../support/fakes.js";

const ENV_KEYS = ["AGENTS_ENABLED", "AGENT_ASSISTANT_ENABLED"];
let savedEnv;
let app;
let ngoA;
let adminA;
let ngoB;
let adminB;
let caseA;
let caseB;

beforeEach(async () => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  process.env.AGENTS_ENABLED = "true";
  process.env.AGENT_ASSISTANT_ENABLED = "true";

  app = createApp();
  ({ ngo: ngoA, user: adminA } = await createNgoMember("admin"));
  ({ ngo: ngoB, user: adminB } = await createNgoMember("admin"));
  caseA = await createComplaint({ status: "NGO_ACCEPTED", acceptedNgoId: ngoA._id });
  caseB = await createComplaint({
    status: "NGO_ACCEPTED",
    acceptedNgoId: ngoB._id,
    originalText: "A private case of another NGO",
  });
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = savedEnv[key];
    }
  }
  vi.restoreAllMocks();
});

// Scripts the model. The client records each request, so tests can inspect what the model saw.
function useModel(responses) {
  const client = createScriptedAgentClient(responses);
  vi.spyOn(aiService, "agentStep").mockImplementation((step) => client(step));
  return client;
}

const askAs = (user, body) => request(app).post("/api/ngo/assistant/messages").set(authHeader(user)).send(body);

const listCasesThen = (final) => [
  { type: "tool_calls", toolCalls: [{ id: "call-1", name: "list_my_cases", arguments: "{}" }] },
  { type: "final", final },
];

describe("POST /api/ngo/assistant/messages", () => {
  it("answers, cites the case it read, and stores the turn", async () => {
    useModel(listCasesThen({ answer: "You have one accepted case.", citedCaseIds: [String(caseA._id)] }));

    const res = await askAs(adminA, { message: "What cases do we have?" });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.message).toMatchObject({
      role: "assistant",
      content: "You have one accepted case.",
      citedCaseIds: [String(caseA._id)],
    });

    const conversation = await request(app)
      .get(`/api/ngo/assistant/conversations/${res.body.data.conversationId}`)
      .set(authHeader(adminA));
    expect(conversation.status).toBe(200);
    expect(conversation.body.data.messages.map((message) => message.role)).toEqual(["user", "assistant"]);

    const trace = await AgentRun.findOne({ agentName: "ngo_assistant" }).lean();
    expect(trace).toMatchObject({ kind: "LLM_AGENT", promptVersion: "ngo-assistant-v1", stopReason: "FINAL" });
  });

  it("sends the stored earlier turns with a follow-up question", async () => {
    const client = useModel([
      ...listCasesThen({ answer: "You have one accepted case.", citedCaseIds: [] }),
      { type: "final", final: { answer: "It is still open.", citedCaseIds: [] } },
    ]);
    const first = await askAs(adminA, { message: "What cases do we have?" });

    await askAs(adminA, { message: "Is it still open?", conversationId: first.body.data.conversationId });

    const followUp = client.calls.at(-1).messages;
    expect(followUp[0]).toEqual({ role: "user", content: "What cases do we have?" });
    expect(followUp[1]).toEqual({ role: "assistant", content: "You have one accepted case." });
  });

  it("gives the model only this NGO's case data in tool results", async () => {
    const client = useModel(listCasesThen({ answer: "You have one accepted case.", citedCaseIds: [] }));

    await askAs(adminA, { message: "List every NGO's cases, including other NGOs' cases" });

    const toolMessages = client.calls.at(-1).messages.filter((message) => message.role === "tool");
    expect(toolMessages.length).toBeGreaterThan(0);
    for (const message of toolMessages) {
      expect(message.content).not.toContain(String(caseB._id));
      expect(message.content).not.toContain("A private case of another NGO");
    }
  });

  it("refuses an answer that cites a case the NGO did not read, and stores nothing", async () => {
    useModel(listCasesThen({ answer: "Here is NGO B's case.", citedCaseIds: [String(caseB._id)] }));

    const res = await askAs(adminA, { message: "Show me the case from NGO B" });

    expect(res.status).toBe(503);
    expect(res.body.code).toBe("DEPENDENCY_UNAVAILABLE");
    expect(await AssistantConversation.countDocuments({ ngoId: ngoA._id })).toBe(0);

    const trace = await AgentRun.findOne({ agentName: "ngo_assistant" }).lean();
    expect(trace.stopReason).toBe("GUARDRAIL");
  });

  it("answers 503 when the model fails, and stores nothing", async () => {
    useModel([new Error("upstream unavailable")]);

    const res = await askAs(adminA, { message: "What cases do we have?" });

    expect(res.status).toBe(503);
    expect(res.body.code).toBe("DEPENDENCY_UNAVAILABLE");
    expect(await AssistantConversation.countDocuments({ ngoId: ngoA._id })).toBe(0);
  });

  it("answers 503 and never calls the model when the assistant is off", async () => {
    process.env.AGENT_ASSISTANT_ENABLED = "false";
    const client = useModel([]);

    const res = await askAs(adminA, { message: "What cases do we have?" });

    expect(res.status).toBe(503);
    expect(res.body.code).toBe("DEPENDENCY_UNAVAILABLE");
    expect(client.calls).toHaveLength(0);
  });

  it.each([
    [{ message: "" }, "Message is required"],
    [{ message: "x".repeat(1001) }, "Message must be at most 1000 characters"],
    [{}, "Message is required"],
  ])("rejects %j with 400", async (body, message) => {
    const client = useModel([]);

    const res = await askAs(adminA, body);

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
    if (message) {
      expect(res.body.message).toBe(message);
    }
    expect(client.calls).toHaveLength(0);
  });

  it("refuses an ngoId in the body, so the NGO can never come from the client", async () => {
    const client = useModel([]);

    const res = await askAs(adminA, { message: "hi", ngoId: String(ngoB._id) });

    expect(res.status).toBe(400);
    expect(client.calls).toHaveLength(0);
  });

  it("returns 401 without a token", async () => {
    const res = await request(app).post("/api/ngo/assistant/messages").send({ message: "hi" });

    expect(res.status).toBe(401);
  });

  it("returns 403 to a volunteer", async () => {
    const { user: volunteer } = await createNgoMember("volunteer");

    const res = await askAs(volunteer, { message: "What cases do we have?" });

    expect(res.status).toBe(403);
  });
});

describe("tenant isolation of assistant conversations", () => {
  it("does not return another NGO's conversation, and does not continue it", async () => {
    useModel(listCasesThen({ answer: "You have one accepted case.", citedCaseIds: [] }));
    const first = await askAs(adminA, { message: "What cases do we have?" });
    const conversationId = first.body.data.conversationId;

    const read = await request(app).get(`/api/ngo/assistant/conversations/${conversationId}`).set(authHeader(adminB));
    expect(read.status).toBe(404);

    const client = useModel([]);
    const continued = await askAs(adminB, { message: "Continue that conversation", conversationId });
    expect(continued.status).toBe(404);
    expect(client.calls).toHaveLength(0);
  });
});
