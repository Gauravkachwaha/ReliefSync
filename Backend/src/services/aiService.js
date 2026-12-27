import axios from "axios";
import { getRequestId } from "../utils/requestContext.js";
import metricsService from "./metricsService.js";

import aiWorkflowCacheService from "./aiWorkflowCacheService.js";
import aiCallLogRepository from "../repositories/aiCallLogRepository.js";
import { logger } from "../utils/logger.js";

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://127.0.0.1:8000";

const AI_SERVICE_API_KEY = process.env.AI_SERVICE_API_KEY || "";

const AI_SERVICE_TIMEOUT_MS =
  Number(process.env.AI_SERVICE_TIMEOUT_MS) || 30000;

const aiClient = axios.create({
  baseURL: AI_SERVICE_URL,
  timeout: AI_SERVICE_TIMEOUT_MS,
  headers: {
    "Content-Type": "application/json",
    "X-Service-Key": AI_SERVICE_API_KEY,
  },
});

// Forward the caller's request id so one complaint can be traced across the
// backend and AI-service logs.
aiClient.interceptors.request.use((config) => {
  const requestId = getRequestId();
  if (requestId) config.headers["X-Request-Id"] = requestId;
  config.metadata = { startedAt: Date.now() };
  return config;
});

// Latency and timeout counts feed GET /api/super-admin/system-health.
aiClient.interceptors.response.use(
  (response) => {
    metricsService.recordAiCall({ durationMs: Date.now() - (response.config.metadata?.startedAt ?? Date.now()) });
    return response;
  },
  (error) => {
    metricsService.recordAiCall({
      durationMs: Date.now() - (error.config?.metadata?.startedAt ?? Date.now()),
      timedOut: error.code === "ECONNABORTED" || error.code === "ETIMEDOUT",
      failed: true,
    });
    return Promise.reject(error);
  },
);

class AiService {
  normalizeForCache(value) {
    return String(value || "")
      .replace(/\s+/g, " ")
      .trim();
  }

  getTtl(name, defaultValue) {
    const value = Number.parseInt(process.env[name], 10);

    if (!Number.isInteger(value) || value < 1) {
      return defaultValue;
    }

    return Math.min(value, 60 * 60 * 24 * 30);
  }

  getServiceError(error, action) {
    const detail =
      error.response?.data?.detail ||
      error.response?.data?.message ||
      error.message ||
      "Unknown AI service error";

    const serviceError = new Error(`AI service could not ${action}: ${detail}`);

    serviceError.status = 503;

    return serviceError;
  }

  async extractStructuredData(rawText, locationHint = null, { complaintId = null } = {}) {
    const normalizedText = this.normalizeForCache(rawText);

    const normalizedLocation = this.normalizeForCache(locationHint);

    const cachePayload = {
      cacheVersion: "rule_extraction_v2",
      textSha256: aiWorkflowCacheService.hashText(normalizedText),
      locationHintSha256: aiWorkflowCacheService.hashText(normalizedLocation),
    };

    return await aiWorkflowCacheService.getOrCompute({
      namespace: "rule-extraction",
      payload: cachePayload,
      ttlSeconds: this.getTtl("AI_EXTRACTION_CACHE_TTL_SECONDS", 21600),
      // A rule-based fallback must not be cached for hours: it would hide the
      // LLM result a later request could get once OpenAI is back.
      shouldCache: (result) => result?.processing_mode === "openai_llm",
      compute: async () => {
        try {
          const response = await aiClient.post("/internal/complaints/extract", {
            text: rawText,
            location_hint: locationHint,
          });

          this.recordAiCallLog({
            complaintId,
            operation: "extract",
            meta: response.data?.meta,
          });

          // The AI service wraps its payload as { success, data: {...} } —
          // the actual extracted fields live one level down, in snake_case.
          const data = response.data?.data || {};

          const requiredPeople = Math.max(
            1,
            Number.parseInt(data.required_people, 10) || 1,
          );

          return {
            ...data,
            location: data.location_hint || locationHint || null,
            category: data.category || "GENERAL_SUPPORT",
            severity: data.severity || "MEDIUM",
            issueType: data.category || "GENERAL_SUPPORT",
            affectedPeople: requiredPeople,
            urgencyHint: data.severity || "MEDIUM",
            requiredSkills: Array.isArray(data.required_skills)
              ? data.required_skills
              : [],
            requiredVolunteers: requiredPeople,
            needsClarification: Boolean(data.needs_clarification),
            clarificationQuestions: Array.isArray(
              data.clarification_questions,
            )
              ? data.clarification_questions
              : [],
          };
        } catch (error) {
          throw this.getServiceError(error, "extract complaint information");
        }
      },
    });
  }

  async calculatePriority(title, rawText, aiExtractedData) {
    const cachePayload = {
      cacheVersion: "priority_v1",
      titleSha256: aiWorkflowCacheService.hashText(
        this.normalizeForCache(title),
      ),
      rawTextSha256: aiWorkflowCacheService.hashText(
        this.normalizeForCache(rawText),
      ),
      extractedDataSha256: aiWorkflowCacheService.hashObject(
        aiExtractedData || {},
      ),
    };

    return await aiWorkflowCacheService.getOrCompute({
      namespace: "priority",
      payload: cachePayload,
      ttlSeconds: this.getTtl("AI_PRIORITY_CACHE_TTL_SECONDS", 21600),
      compute: async () => {
        try {
          const response = await aiClient.post(
            "/internal/complaints/priority",
            {
              title,
              raw_text: rawText,
              ai_extracted_data: aiExtractedData,
            },
          );

          // Same wrapper as extractStructuredData: { success, data: {...} }.
          return response.data?.data || {};
        } catch (error) {
          throw this.getServiceError(error, "calculate complaint priority");
        }
      },
    });
  }

  async generateNeedSummary(title, priority, extractedData) {
    const cachePayload = {
      cacheVersion: "summary_v1",
      titleSha256: aiWorkflowCacheService.hashText(
        this.normalizeForCache(title),
      ),
      prioritySha256: aiWorkflowCacheService.hashObject(priority || {}),
      extractedDataSha256: aiWorkflowCacheService.hashObject(
        extractedData || {},
      ),
    };

    return await aiWorkflowCacheService.getOrCompute({
      namespace: "need-summary",
      payload: cachePayload,
      ttlSeconds: this.getTtl("AI_SUMMARY_CACHE_TTL_SECONDS", 21600),
      compute: async () => {
        try {
          const response = await aiClient.post("/internal/needs/summary", {
            title,
            priority,
            extracted_data: extractedData,
          });

          // Same wrapper as extractStructuredData: { success, data: {...} }.
          return response.data?.data || {};
        } catch (error) {
          throw this.getServiceError(error, "generate need summary");
        }
      },
    });
  }

  async predictSpamInShadowMode(text) {
    try {
      const response = await aiClient.post("/internal/ml/spam/predict", {
        text,
      });

      return response.data;
    } catch (error) {
      throw this.getServiceError(error, "score spam with the ML model");
    }
  }

  async createSemanticEmbedding(text) {
    try {
      const response = await aiClient.post("/internal/ml/embeddings/encode", {
        text,
      });

      return response.data;
    } catch (error) {
      throw this.getServiceError(error, "create semantic embedding");
    }
  }

  // Usage metadata is best-effort: the write is not awaited, and a failure is
  // logged so it can never fail the request that produced the AI result.
  recordAiCallLog({ complaintId = null, operation, meta }) {
    if (!meta || typeof meta !== "object") return;

    aiCallLogRepository
      .create({
        complaintId,
        operation,
        promptVersion: meta.promptVersion ?? null,
        model: meta.model ?? null,
        inputTokens: meta.inputTokens ?? null,
        outputTokens: meta.outputTokens ?? null,
        latencyMs: meta.latencyMs ?? null,
        costUsd: meta.costUsd ?? null,
        fallbackReason: meta.fallbackReason ?? null,
      })
      .catch((error) => {
        logger.warn({ err: error.message, operation }, "ai.call_log_write_failed");
      });
  }

  async classifyComplaintInShadowMode(text, { complaintId = null } = {}) {
    try {
      const response = await aiClient.post(
        "/internal/ml/complaint-classifier/predict",
        {
          text,
        },
      );

      this.recordAiCallLog({
        complaintId,
        operation: "classify",
        meta: response.data?.meta,
      });

      return response.data;
    } catch (error) {
      throw this.getServiceError(
        error,
        "classify complaint category and severity",
      );
    }
  }

  // Guideline retrieval for the triage agent's searchGuidelines tool. Returns { chunks }.
  async retrieveGuidelines({ query, topK }) {
    try {
      const response = await aiClient.post("/internal/rag/retrieve", {
        query,
        top_k: topK,
      });

      return response.data;
    } catch (error) {
      throw this.getServiceError(error, "retrieve guidelines");
    }
  }

  // One stateless model turn for an agent. The loop and tool execution stay in Express.
  async agentStep({ agent, messages, tools }) {
    try {
      const response = await aiClient.post("/internal/agent/step", {
        agent,
        messages,
        tools,
      });

      return response.data;
    } catch (error) {
      throw this.getServiceError(error, "run agent step");
    }
  }

  async pingFastApiService() {
    try {
      const response = await aiClient.get("/internal/ping");

      return response.data;
    } catch (error) {
      throw this.getServiceError(error, "reach FastAPI service");
    }
  }
}

export default new AiService();
