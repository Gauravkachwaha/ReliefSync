import { vi } from "vitest";

import aiService from "../../src/services/aiService.js";
import aiWorkflowCacheService from "../../src/services/aiWorkflowCacheService.js";

// Minimal in-memory stand-in for the node-redis v4+ client calls the
// backend makes (SET NX EX, GET, DEL, and the release-if-owner script).
export function createFakeRedis() {
  const store = new Map();

  return {
    store,

    async set(key, value, options = {}) {
      if (options.condition === "NX" && store.has(key)) {
        return null;
      }

      store.set(key, String(value));
      return "OK";
    },

    async get(key) {
      return store.has(key) ? store.get(key) : null;
    },

    async del(key) {
      return store.delete(key) ? 1 : 0;
    },

    // Only the release-if-owner script is used by the backend.
    async eval(_script, { keys, arguments: args }) {
      if (store.get(keys[0]) === args[0]) {
        store.delete(keys[0]);
        return 1;
      }

      return 0;
    },
  };
}

// A client whose every call fails, as when Redis drops mid-request.
export function createFailingRedis() {
  const fail = async () => {
    throw new Error("Redis connection lost");
  };

  return { set: fail, get: fail, del: fail, eval: fail };
}

export function useRedisClient(client) {
  return vi.spyOn(aiWorkflowCacheService, "getClient").mockResolvedValue(client);
}

export function useRedisUnavailable() {
  return vi.spyOn(aiWorkflowCacheService, "getClient").mockResolvedValue(null);
}

const serviceUnavailable = () => {
  const error = new Error("AI service could not respond: connect ECONNREFUSED");
  error.status = 503;
  return error;
};

// Puts the AI service into a known state. Pass an object of method
// overrides; every other AI method rejects as if the service were down.
export function mockAiService(overrides = {}) {
  const methods = [
    "extractStructuredData",
    "calculatePriority",
    "generateNeedSummary",
    "predictSpamInShadowMode",
    "createSemanticEmbedding",
    "classifyComplaintInShadowMode",
    "pingFastApiService",
  ];

  const spies = {};

  for (const method of methods) {
    const implementation = overrides[method] ?? (async () => {
      throw serviceUnavailable();
    });

    spies[method] = vi.spyOn(aiService, method).mockImplementation(implementation);
  }

  return spies;
}

export const extractionResult = (overrides = {}) => ({
  summary: "Two injured people need first aid near the market",
  category: "MEDICAL_SUPPORT",
  severity: "HIGH",
  affectedPeople: 1,
  requiredSkills: ["first aid"],
  needsClarification: false,
  clarificationQuestions: [],
  processingMode: "test",
  ...overrides,
});

// Scripted stand-in for aiService.agentStep. Each entry is the step response to return
// (or an Error to throw). CI never calls OpenAI, so agent tests use this client.
export function createScriptedAgentClient(responses) {
  const queue = [...responses];
  const calls = [];

  async function client(request) {
    calls.push(request);
    const next = queue.shift();
    if (next === undefined) {
      throw new Error("scripted agent client has no response left");
    }
    if (next instanceof Error) {
      throw next;
    }
    return { meta: { model: "scripted", inputTokens: 0, outputTokens: 0 }, ...next };
  }

  client.calls = calls;
  return client;
}
