import { getAgentConfig } from "../config/agentConfig.js";
import { getClarificationConfig } from "../config/clarificationConfig.js";
import { enqueueClarificationAgent } from "../queues/reliefBackgroundQueue.js";
import { getLocationConfig } from "../config/locationConfig.js";
import { isValidLatLng, toPoint } from "../utils/geo.js";
import crypto from "crypto";
import complaintClassificationPolicyService from "./complaintClassificationPolicyService.js";
import complaintRepository from "../repositories/complaintRepository.js";
import spamService from "./spamService.js";
import complaintSpamScreeningService from "./complaintSpamScreeningService.js";
import semanticDuplicateService from "./semanticDuplicateService.js";
import fingerprintClaimService from "./fingerprintClaimService.js";
import aiService from "./aiService.js";
import ngoImpactService from "./ngoImpactService.js";

// Agent run logs keep the size and a short hash of the complaint text, never the text itself.
// Citizens write personal details into complaints, and these logs are read by admins.
const describeComplaintText = (text) => {
  const value = String(text ?? "");
  return {
    textLength: value.length,
    textSha256Prefix: crypto.createHash("sha256").update(value, "utf8").digest("hex").slice(0, 16),
  };
};
import ngoRedispatchService from "./ngoRedispatchService.js";
import agentLogService from "./agentLogService.js";
import Complaint from "../models/Complaint.js";
import { getFingerprintClaimConfig } from "../config/fingerprintClaimConfig.js";
import { logger } from "../utils/logger.js";

class ComplaintService {
  hashTrackingToken(token) {
    return crypto.createHash("sha256").update(token).digest("hex");
  }

  clampProbability(value) {
    const numericValue = Number(value);

    if (!Number.isFinite(numericValue)) {
      return null;
    }

    return Math.max(0, Math.min(1, numericValue));
  }

  getRankedScores(value) {
    if (!Array.isArray(value)) {
      return [];
    }

    return value.slice(0, 10).map((item) => ({
      label: String(item?.label || ""),
      description: String(item?.description || ""),
      score: this.clampProbability(item?.score),
    }));
  }

  // --- Duplicate Detection Helpers ---

  normalizeForSimilarity(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  getTokenSet(text) {
    return new Set(
      this.normalizeForSimilarity(text)
        .split(" ")
        .filter((t) => t.length >= 3)
    );
  }

  getJaccardSimilarity(textA, textB) {
    const setA = this.getTokenSet(textA);
    const setB = this.getTokenSet(textB);
    if (setA.size === 0 && setB.size === 0) return 1;
    if (setA.size === 0 || setB.size === 0) return 0;
    const intersection = [...setA].filter((t) => setB.has(t)).length;
    const union = new Set([...setA, ...setB]).size;
    return intersection / union;
  }

  async findTextSimilarRecentComplaint(text, locationHint, withinMinutes = 60) {
    const since = new Date(Date.now() - withinMinutes * 60 * 1000);
    // Only check active/routed complaints — spam/blocked ones don't count
    const recentComplaints = await Complaint.find({
      createdAt: { $gte: since },
      status: {
        $nin: ["BLOCKED", "DUPLICATE"],
      },
    })
      .select("_id complaintId originalText locationHint status")
      .limit(200)
      .lean();

    const JACCARD_THRESHOLD = 0.72;

    for (const c of recentComplaints) {
      const similarity = this.getJaccardSimilarity(text, c.originalText);
      if (similarity >= JACCARD_THRESHOLD) {
        logger.info(`🔁 Text-similarity duplicate found: ${c.complaintId} (Jaccard=${similarity.toFixed(3)})`);
        return c;
      }
    }
    return null;
  }

  // -----------------------------------

  getEmptyClassifierAudit(status = "NOT_RUN") {
    return {
      mlClassificationStatus: status,
      mlClassifierModelName: null,
      mlPredictedCategory: null,
      mlCategoryConfidence: null,
      mlCategoryRankedScores: [],
      mlPredictedSeverity: null,
      mlSeverityConfidence: null,
      mlSeverityRankedScores: [],
      mlClassifierScoredAt: null,
      mlClassifierShadowMode: true,
    };
  }

  async getClassifierAudit(text, complaintId = null) {
    try {
      const result = await aiService.classifyComplaintInShadowMode(text, { complaintId });

      const category = result?.category || {};
      const severity = result?.severity || {};

      const audit = {
        mlClassificationStatus: "SCORED",
        mlClassifierModelName: result?.modelName || null,
        mlPredictedCategory: category?.label || null,
        mlCategoryConfidence: this.clampProbability(category?.confidence),
        mlCategoryRankedScores: this.getRankedScores(category?.rankedScores),
        mlPredictedSeverity: severity?.label || null,
        mlSeverityConfidence: this.clampProbability(severity?.confidence),
        mlSeverityRankedScores: this.getRankedScores(severity?.rankedScores),
        mlClassifierScoredAt: new Date(),
        mlClassifierShadowMode: result?.shadowMode !== false,
      };

      logger.info(`🧠 Classifier shadow result → Category: ${audit.mlPredictedCategory} (${audit.mlCategoryConfidence}), Severity: ${audit.mlPredictedSeverity} (${audit.mlSeverityConfidence})`);

      return audit;
    } catch (error) {
      logger.warn(`⚠️ Complaint classifier unavailable. Rule extraction continues: ${error.message}`);

      return this.getEmptyClassifierAudit("UNAVAILABLE");
    }
  }

  async generateUniqueComplaintId() {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const complaintId = `RS-${crypto
        .randomBytes(6)
        .toString("hex")
        .toUpperCase()}`;

      const existingComplaint =
        await complaintRepository.findByComplaintId(complaintId);

      if (!existingComplaint) {
        return complaintId;
      }
    }

    throw new Error("Could not generate a unique complaint ID");
  }

  getStatusFromSpamDecision(decision) {
    if (decision === "BLOCK") {
      return "BLOCKED";
    }

    if (decision === "HOLD_FOR_REVIEW") {
      return "REVIEW_REQUIRED";
    }

    return "SUBMITTED";
  }

  getDuplicateScreeningResult() {
    return {
      ruleSpamScore: 0.5,
      ruleSpamDecision: "HOLD_FOR_REVIEW",
      ruleFlags: ["DUPLICATE_CONTENT"],

      mlSpamStatus: "NOT_RUN",
      mlSpamProbability: null,
      mlSpamClassification: null,
      mlSpamRawLabel: null,
      mlSpamRawScore: null,
      mlSpamModelName: null,
      mlSpamScoredAt: null,
      mlSpamShadowMode: true,

      finalSpamScore: 0.5,
      finalSpamDecision: "HOLD_FOR_REVIEW",
    };
  }

  getExactDuplicateSemanticResult(duplicateComplaint) {
    return {
      semanticEmbedding: null,
      semanticEmbeddingModelName: null,
      semanticEmbeddingCreatedAt: null,
      semanticDuplicateStatus: "EXACT_DUPLICATE",
      semanticDuplicateOfComplaintId: duplicateComplaint._id,
      semanticDuplicateScore: 1,
      semanticDuplicateCheckedAt: new Date(),
    };
  }

  // Decides whether this submission is an exact-fingerprint duplicate,
  // using an atomic Redis claim so two simultaneous identical submissions
  // can't both read "no duplicate" before either has written to Mongo.
  async resolveFingerprintDuplicate(contentFingerprint, complaintId) {
    const claimResult = await fingerprintClaimService.claim(
      contentFingerprint,
      complaintId,
    );

    if (!claimResult.redisAvailable) {
      // Redis is down — fall back to the old check-then-write query.
      // This reintroduces the race only for the duration of the outage.
      const duplicateSince = new Date(Date.now() - 24 * 60 * 60 * 1000);

      return await complaintRepository.findRecentByContentFingerprint(
        contentFingerprint,
        duplicateSince,
      );
    }

    if (claimResult.wonClaim) {
      return null;
    }

    // The winner claims the fingerprint first and only writes its complaint
    // after spam/duplicate screening, so for a simultaneous submission the
    // owner usually doesn't exist yet. Wait for it instead of assuming it
    // crashed, otherwise both requests would proceed as the original.
    const duplicateComplaint = await this.waitForClaimOwner(
      claimResult.ownerComplaintId,
    );

    if (duplicateComplaint) {
      return duplicateComplaint;
    }

    // The owner never appeared (e.g. it crashed before writing). Fail open:
    // take over the claim and treat this submission as the original instead
    // of blocking it on a ghost owner.
    await fingerprintClaimService.reassign(contentFingerprint, complaintId);

    return null;
  }

  async waitForClaimOwner(ownerComplaintId) {
    const { ownerWaitMs, ownerPollIntervalMs } = getFingerprintClaimConfig();

    const deadline = Date.now() + ownerWaitMs;

    for (;;) {
      const owner = await complaintRepository.findByComplaintId(ownerComplaintId);

      if (owner || Date.now() >= deadline) {
        return owner;
      }

      await new Promise((resolve) => setTimeout(resolve, ownerPollIntervalMs));
    }
  }

  getPublicMessage(status) {
    if (status === "BLOCKED") {
      return "Your complaint was received but cannot be processed automatically.";
    }

    if (status === "REVIEW_REQUIRED") {
      return "Your complaint was received but a very similar report may already be active. It has been flagged for human review before routing.";
    }

    if (status === "DUPLICATE") {
      return "An identical complaint has already been submitted recently. Use your tracking link to follow the original report's progress.";
    }

    if (status === "PROCESSING") {
      return "Your complaint is safely recorded and is being processed.";
    }

    if (status === "NEEDS_CLARIFICATION") {
      return "Your complaint was understood, but more details are needed before NGO routing.";
    }

    if (status === "READY_FOR_ROUTING") {
      return "Your complaint has been recorded and is being dispatched to verified NGOs in the network.";
    }

    if (status === "NGOS_NOTIFIED") {
      return "Your complaint was sent to suitable verified NGOs for review.";
    }

    if (status === "NGO_ACCEPTED") {
      return "An NGO has accepted your complaint and is arranging support.";
    }

    if (
      status === "VOLUNTEER_MATCHING" ||
      status === "PARTIALLY_ASSIGNED" ||
      status === "FULLY_ASSIGNED"
    ) {
      return "The NGO is matching volunteers for your complaint.";
    }

    if (status === "IN_PROGRESS") {
      return "Support is currently in progress.";
    }

    if (status === "RESOLVED") {
      return "Support for this complaint has been marked as completed.";
    }

    return "Complaint submitted successfully. Save your private tracking link.";
  }

  // The clarification agent is advisory and off by default. Queueing runs after the status is
  // saved, and a failure is logged without changing the complaint or the citizen's response.
  async queueClarificationIfEnabled(complaint) {
    if (!getAgentConfig().clarificationEnabled) {
      return;
    }

    try {
      await enqueueClarificationAgent({
        complaintId: complaint._id,
        round: complaint.clarificationCount ?? 0,
      });
    } catch (error) {
      logger.warn(`⚠️ Clarification agent could not be queued: ${error.message}`);
    }
  }

  async processAllowedComplaint(complaint) {
    await complaintRepository.updateById(complaint._id, {
      status: "PROCESSING",
    });

    const classifierAuditPromise = this.getClassifierAudit(
      complaint.originalText,
      complaint._id,
    );

    try {
      const extractedData = await aiService.extractStructuredData(
        complaint.originalText,
        complaint.locationHint,
        { complaintId: complaint._id },
      );

      const classifierAudit = await classifierAuditPromise;

      const classificationDecision =
        complaintClassificationPolicyService.resolve({
          ruleCategory: extractedData.category,
          ruleSeverity: extractedData.severity,
          classifierAudit,
        });

      const requiredPeople = Math.max(
        1,
        Number.parseInt(extractedData.affectedPeople, 10) || 1,
      );

      const requiredSkills = Array.isArray(extractedData.requiredSkills)
        ? extractedData.requiredSkills
        : [];

      const extractionStatus = extractedData.needsClarification
        ? "NEEDS_CLARIFICATION"
        : "READY_FOR_ROUTING";

      // A strong ML-vs-rule category conflict needs review.
      // It must not silently route the complaint to a potentially wrong NGO.
      const nextStatus =
        classificationDecision.classificationReviewRequired &&
        extractionStatus === "READY_FOR_ROUTING"
          ? "REVIEW_REQUIRED"
          : extractionStatus;

      let updatedComplaint = await complaintRepository.updateById(
        complaint._id,
        {
          aiExtractedData: extractedData,

          category: classificationDecision.category,
          severity: classificationDecision.severity,

          finalCategorySource: classificationDecision.finalCategorySource,

          finalSeveritySource: classificationDecision.finalSeveritySource,

          ...classifierAudit,

          // The model is no longer purely shadow-only when policy is active.
          mlClassifierShadowMode:
            !classificationDecision.classificationPolicyEnabled,

          classificationPolicyEnabled:
            classificationDecision.classificationPolicyEnabled,

          classificationPolicyStatus:
            classificationDecision.classificationPolicyStatus,

          classificationPolicyFlags:
            classificationDecision.classificationPolicyFlags,

          classificationReviewRequired:
            classificationDecision.classificationReviewRequired,

          requiredPeople,
          requiredSkills,
          status: nextStatus,
        },
      );

      // Log Complaint Intake Agent run
      await agentLogService.logRun({
        complaintId: updatedComplaint._id,
        agentType: "Complaint Intake Agent",
        toolCalls: [
          {
            toolName: "extractComplaintData",
            args: { ...describeComplaintText(updatedComplaint.originalText), locationHint: updatedComplaint.locationHint },
            result: {
              category: updatedComplaint.category,
              severity: updatedComplaint.severity,
              requiredPeople,
              requiredSkills
            }
          }
        ],
        decisionSummary: `Extracted complaint category "${updatedComplaint.category}" and severity "${updatedComplaint.severity}". Status set to "${nextStatus}".`,
        status: "SUCCESS"
      });

      // If clarification is needed, log Clarification Agent run
      if (nextStatus === "NEEDS_CLARIFICATION") {
        await this.queueClarificationIfEnabled(updatedComplaint);

        await agentLogService.logRun({
          complaintId: updatedComplaint._id,
          agentType: "Clarification Agent",
          toolCalls: [
            {
              toolName: "requestMissingDetails",
              args: {
                ...describeComplaintText(updatedComplaint.originalText),
                locationHint: updatedComplaint.locationHint,
                needsClarification: true
              },
              result: {
                questions: updatedComplaint.aiExtractedData?.clarificationQuestions || [
                  "Please provide more specific details."
                ]
              }
            }
          ],
          decisionSummary: `Clarification questions generated: ${JSON.stringify(updatedComplaint.aiExtractedData?.clarificationQuestions)}`,
          status: "SUCCESS"
        });
      }

      if (nextStatus === "READY_FOR_ROUTING") {
        try {
          const routingResult = await ngoRedispatchService.dispatchNextNgoWave({
            complaintId: updatedComplaint._id,
            trigger: "INITIAL_ROUTING",
          });

          if (routingResult.complaint) {
            updatedComplaint = routingResult.complaint;
          }
        } catch (routingError) {
          logger.error({ detail: [routingError.message, routingError.stack] }, `❌ NGO routing failed for complaint ${complaint.complaintId}`);
        }
      }

      return updatedComplaint;
    } catch (error) {
      const classifierAudit = await classifierAuditPromise;

      logger.error({ err: error.message }, `❌ AI extraction failed for complaint ${complaint.complaintId}`);

      // FALLBACK: Even when AI is unavailable, route complaint to all NGOs
      // with a default GENERAL_SUPPORT category so it never gets stuck at PROCESSING.
      const fallbackCategory = "GENERAL_SUPPORT";
      const fallbackSeverity = "MEDIUM";

      let fallbackComplaint = await complaintRepository.updateById(complaint._id, {
        ...classifierAudit,
        category: fallbackCategory,
        severity: fallbackSeverity,
        finalCategorySource: "RULE",
        finalSeveritySource: "RULE",
        classificationPolicyEnabled: false,
        classificationPolicyStatus: "ML_UNAVAILABLE",
        classificationPolicyFlags: ["AI_EXTRACTION_FAILED", "FALLBACK_CATEGORY_ASSIGNED"],
        classificationReviewRequired: false,
        requiredPeople: 1,
        requiredSkills: [],
        status: "READY_FOR_ROUTING",
      });

      // Still attempt NGO routing with the fallback category
      try {
        const routingResult = await ngoRedispatchService.dispatchNextNgoWave({
          complaintId: fallbackComplaint._id,
          trigger: "INITIAL_ROUTING",
        });

        if (routingResult.complaint) {
          fallbackComplaint = routingResult.complaint;
        }
      } catch (routingError) {
        logger.error({ detail: [routingError.message, routingError.stack] }, `❌ Fallback NGO routing also failed for complaint ${complaint.complaintId}`);
      }

      return fallbackComplaint;
    }
  }

  // The citizen's opt-in coordinates become a GeoJSON point, unless the fix is
  // too imprecise to be useful (then it is dropped, not stored).
  buildLocation({ latitude, longitude, locationAccuracyM }) {
    if (!isValidLatLng(latitude, longitude)) return null;
    if (Number.isFinite(locationAccuracyM) && locationAccuracyM > getLocationConfig().maxAccuracyMeters) return null;

    return { location: toPoint(latitude, longitude), locationAccuracyM: Number.isFinite(locationAccuracyM) ? Math.round(locationAccuracyM) : null };
  }

  async createGuestComplaint({ text, locationHint, sourceType, latitude, longitude, locationAccuracyM }) {
    const cleanText = text.trim();
    const cleanLocationHint = locationHint?.trim() || null;

    const contentFingerprint = spamService.createContentFingerprint(
      cleanText,
      cleanLocationHint,
    );

    // Generated up front so it can be used as the Redis claim's value —
    // whichever request wins the atomic claim below owns this ID.
    const complaintId = await this.generateUniqueComplaintId();

    const duplicateComplaint = await this.resolveFingerprintDuplicate(
      contentFingerprint,
      complaintId,
    );

    let screeningResult;
    let semanticResult;
    let complaintStatus;
    let duplicateOfComplaintId = null;

    if (duplicateComplaint) {
      screeningResult = this.getDuplicateScreeningResult();

      semanticResult = this.getExactDuplicateSemanticResult(duplicateComplaint);

      complaintStatus = "DUPLICATE";
      duplicateOfComplaintId = duplicateComplaint._id;
    } else {
      const [spamResult, duplicateResult] = await Promise.all([
        complaintSpamScreeningService.screenComplaintText(cleanText),
        semanticDuplicateService.checkForPossibleDuplicate({
          text: cleanText,
          locationHint: cleanLocationHint,
        }),
      ]);

      screeningResult = spamResult;
      semanticResult = duplicateResult;

      complaintStatus = this.getStatusFromSpamDecision(
        screeningResult.finalSpamDecision,
      );

      // Semantic duplicate check: AI hit
      if (
        screeningResult.finalSpamDecision === "ALLOW" &&
        semanticResult.semanticDuplicateStatus === "POSSIBLE_DUPLICATE"
      ) {
        complaintStatus = "REVIEW_REQUIRED";
      }

      // Fallback: when AI embedding service is unavailable, run Jaccard token-overlap check
      // This catches near-identical resubmissions even without the ML service running.
      if (
        screeningResult.finalSpamDecision === "ALLOW" &&
        semanticResult.semanticDuplicateStatus === "UNAVAILABLE"
      ) {
        try {
          const textSimilarMatch = await this.findTextSimilarRecentComplaint(
            cleanText,
            cleanLocationHint,
            60, // look back 60 minutes
          );

          if (textSimilarMatch) {
            complaintStatus = "REVIEW_REQUIRED";
            // Inject a pseudo-semantic result so the DB record reflects what happened
            semanticResult = {
              ...semanticResult,
              semanticDuplicateStatus: "POSSIBLE_DUPLICATE",
              semanticDuplicateOfComplaintId: textSimilarMatch._id,
              semanticDuplicateScore: null,
              semanticDuplicateCheckedAt: new Date(),
            };
          }
        } catch (jaccardError) {
          logger.warn(`⚠️ Jaccard fallback check failed: ${jaccardError.message}`);
        }
      }
    }

    const trackingToken = crypto.randomBytes(32).toString("hex");

    let complaint = await complaintRepository.create({
      complaintId,
      guestTrackingTokenHash: this.hashTrackingToken(trackingToken),
      originalText: cleanText,
      locationHint: cleanLocationHint,
      ...this.buildLocation({ latitude, longitude, locationAccuracyM }),
      sourceType,
      contentFingerprint,

      spamScore: screeningResult.finalSpamScore,
      spamDecision: screeningResult.finalSpamDecision,
      spamRuleFlags: screeningResult.ruleFlags,

      ruleSpamScore: screeningResult.ruleSpamScore,
      ruleSpamDecision: screeningResult.ruleSpamDecision,

      mlSpamStatus: screeningResult.mlSpamStatus,
      mlSpamProbability: screeningResult.mlSpamProbability,
      mlSpamClassification: screeningResult.mlSpamClassification,
      mlSpamRawLabel: screeningResult.mlSpamRawLabel,
      mlSpamRawScore: screeningResult.mlSpamRawScore,
      mlSpamModelName: screeningResult.mlSpamModelName,
      mlSpamScoredAt: screeningResult.mlSpamScoredAt,
      mlSpamShadowMode: screeningResult.mlSpamShadowMode,

      finalSpamDecision: screeningResult.finalSpamDecision,

      semanticEmbedding: semanticResult.semanticEmbedding,
      semanticEmbeddingModelName: semanticResult.semanticEmbeddingModelName,
      semanticEmbeddingCreatedAt: semanticResult.semanticEmbeddingCreatedAt,
      semanticDuplicateStatus: semanticResult.semanticDuplicateStatus,
      semanticDuplicateOfComplaintId:
        semanticResult.semanticDuplicateOfComplaintId,
      semanticDuplicateScore: semanticResult.semanticDuplicateScore,
      semanticDuplicateCheckedAt: semanticResult.semanticDuplicateCheckedAt,

      duplicateOfComplaintId,
      status: complaintStatus,
    });

    if (!duplicateComplaint && complaintStatus === "BLOCKED") {
      // A blocked complaint doesn't count as "the original" for dedupe
      // purposes (mirrors the BLOCKED exclusion in the Mongo fallback
      // query) — free the fingerprint immediately instead of holding it
      // for the rest of the 24h claim window.
      await fingerprintClaimService.release(contentFingerprint, complaintId);
    }

    const canContinueAutomatically =
      !duplicateComplaint &&
      complaintStatus !== "REVIEW_REQUIRED" &&
      screeningResult.finalSpamDecision === "ALLOW" &&
      semanticResult.semanticDuplicateStatus !== "POSSIBLE_DUPLICATE";

    if (canContinueAutomatically) {
      complaint = await this.processAllowedComplaint(complaint);
    }

    return {
      complaintId: complaint.complaintId,
      trackingToken,
      status: complaint.status,
      spamDecision: complaint.finalSpamDecision,
      message: this.getPublicMessage(complaint.status),
      createdAt: complaint.createdAt,
    };
  }

  // Citizen feedback on a resolved complaint, accepted once. The tracking token
  // proves ownership, as it does for every public complaint route.
  async submitFeedback({ complaintId, trackingToken, rating, comments }) {
    const complaint =
      await complaintRepository.findByComplaintIdWithTrackingHash(complaintId);

    if (!complaint) {
      const error = new Error("Complaint not found");

      error.status = 404;

      throw error;
    }

    const submittedHashBuffer = Buffer.from(
      this.hashTrackingToken(trackingToken),
      "hex",
    );

    const storedHashBuffer = Buffer.from(complaint.guestTrackingTokenHash || "", "hex");

    if (
      storedHashBuffer.length !== submittedHashBuffer.length ||
      !crypto.timingSafeEqual(storedHashBuffer, submittedHashBuffer)
    ) {
      const error = new Error("Invalid tracking token");

      error.status = 401;

      throw error;
    }

    if (complaint.status !== "RESOLVED") {
      const error = new Error(
        "Feedback can only be submitted for resolved complaints",
      );

      error.status = 400;

      throw error;
    }

    const updatedComplaint = await complaintRepository.recordFeedbackOnce(
      complaint._id,
      { rating, comments, submittedAt: new Date() },
    );

    if (!updatedComplaint) {
      const error = new Error("Feedback has already been submitted for this complaint");

      error.status = 409;

      throw error;
    }

    if (updatedComplaint.acceptedNgoId) {
      ngoImpactService
        .recalculateNgoImpact(updatedComplaint.acceptedNgoId)
        .catch((err) => {
          logger.error({ err: err.message }, "NGO impact recalculation error after feedback");
        });
    }

    return {
      complaintId: updatedComplaint.complaintId,
      feedback: updatedComplaint.feedback,
    };
  }

  async loadComplaintByTrackingToken(complaintId, trackingToken) {
    const complaint =
      await complaintRepository.findByComplaintIdWithTrackingHash(complaintId);

    const invalidTrackingAccess = () => {
      const error = new Error(
        "Complaint not found or tracking token is invalid",
      );

      error.status = 404;

      return error;
    };

    if (!complaint || !complaint.guestTrackingTokenHash) {
      throw invalidTrackingAccess();
    }

    const submittedTokenHash = this.hashTrackingToken(trackingToken);

    const storedHashBuffer = Buffer.from(
      complaint.guestTrackingTokenHash,
      "hex",
    );

    const submittedHashBuffer = Buffer.from(submittedTokenHash, "hex");

    if (
      storedHashBuffer.length !== submittedHashBuffer.length ||
      !crypto.timingSafeEqual(storedHashBuffer, submittedHashBuffer)
    ) {
      throw invalidTrackingAccess();
    }

    return complaint;
  }

  async getTrackedComplaint(complaintId, trackingToken) {
    const complaint = await this.loadComplaintByTrackingToken(
      complaintId,
      trackingToken,
    );

    // Questions are shown only while the citizen is expected to answer. The agent's questions
    // win; the extraction's questions are the fallback.
    const awaitingAnswer = complaint.status === "NEEDS_CLARIFICATION";
    const agentQuestions = complaint.clarificationQuestions?.length
      ? complaint.clarificationQuestions
      : complaint.aiExtractedData?.clarificationQuestions || [];

    return {
      complaintId: complaint.complaintId,
      sourceType: complaint.sourceType,
      locationHint: complaint.locationHint,
      status: complaint.status,
      spamDecision: complaint.finalSpamDecision || complaint.spamDecision,
      summary: complaint.aiExtractedData?.summary || null,
      needsClarification: Boolean(
        complaint.aiExtractedData?.needsClarification,
      ),
      clarificationQuestions: awaitingAnswer ? agentQuestions : [],
      clarificationLanguage: awaitingAnswer
        ? complaint.clarificationLanguage ?? null
        : null,
      category: complaint.category,
      severity: complaint.severity,
      requiredPeople: complaint.requiredPeople,
      requiredSkills: complaint.requiredSkills,
      assignedPeopleCount: complaint.assignedPeopleCount,
      createdAt: complaint.createdAt,
      updatedAt: complaint.updatedAt,
      feedback: complaint.feedback || null,
    };
  }

  // Resolves the "NEEDS_CLARIFICATION" dead end: the citizen answers the
  // clarification questions from their tracking link, the answer is folded
  // into the complaint text, and extraction/classification/routing re-run
  // from scratch exactly like a first-time submission.
  async submitClarification({
    complaintId,
    trackingToken,
    additionalText,
    locationHint,
  }) {
    const complaint = await this.loadComplaintByTrackingToken(
      complaintId,
      trackingToken,
    );

    if (complaint.status === "PROCESSING") {
      const error = new Error(
        "This complaint is already being clarified",
      );

      error.status = 409;

      throw error;
    }

    if (complaint.status !== "NEEDS_CLARIFICATION") {
      const error = new Error(
        "This complaint is not currently awaiting clarification",
      );

      error.status = 400;

      throw error;
    }

    const { maxRounds } = getClarificationConfig();

    const cleanAdditionalText = additionalText.trim();

    const mergedText = `${complaint.originalText}\n\nAdditional details: ${cleanAdditionalText}`.slice(
      0,
      5000,
    );

    const cleanLocationHint =
      locationHint?.trim() || complaint.locationHint || null;

    // The merged text is new content from an anonymous citizen, so it gets the
    // same spam and duplicate screening as a first submission before any reprocessing.
    const [screeningResult, duplicateResult] = await Promise.all([
      complaintSpamScreeningService.screenComplaintText(mergedText),
      semanticDuplicateService.checkForPossibleDuplicate({
        text: mergedText,
        locationHint: cleanLocationHint,
      }),
    ]);

    const isPossibleDuplicate =
      duplicateResult.semanticDuplicateStatus === "POSSIBLE_DUPLICATE";

    const nextStatus =
      screeningResult.finalSpamDecision !== "ALLOW"
        ? this.getStatusFromSpamDecision(screeningResult.finalSpamDecision)
        : isPossibleDuplicate
          ? "REVIEW_REQUIRED"
          : "SUBMITTED";

    // Claiming is the only write that may start processing. A concurrent answer
    // loses the conditional update and gets 409; an answer past the round cap
    // goes to review without running the pipeline.
    const claimedComplaint = await complaintRepository.claimForClarification(
      complaint._id,
      maxRounds,
      {
        originalText: mergedText,
        locationHint: cleanLocationHint,

        // Questions from the previous round must not show for this one.
        clarificationQuestions: [],
        clarificationLanguage: null,

        spamScore: screeningResult.finalSpamScore,
        spamDecision: screeningResult.finalSpamDecision,
        spamRuleFlags: screeningResult.ruleFlags,
        ruleSpamScore: screeningResult.ruleSpamScore,
        ruleSpamDecision: screeningResult.ruleSpamDecision,
        finalSpamDecision: screeningResult.finalSpamDecision,

        semanticDuplicateStatus: duplicateResult.semanticDuplicateStatus,
        semanticDuplicateOfComplaintId: duplicateResult.semanticDuplicateOfComplaintId,
        semanticDuplicateScore: duplicateResult.semanticDuplicateScore,
        semanticDuplicateCheckedAt: duplicateResult.semanticDuplicateCheckedAt,
      },
    );

    if (!claimedComplaint) {
      const reviewComplaint =
        await complaintRepository.moveExhaustedClarificationToReview(
          complaint._id,
          maxRounds,
        );

      if (!reviewComplaint) {
        const error = new Error(
          "This complaint is already being clarified",
        );

        error.status = 409;

        throw error;
      }

      return {
        complaintId: reviewComplaint.complaintId,
        status: reviewComplaint.status,
        needsClarification: false,
        clarificationQuestions: [],
        message: this.getPublicMessage(reviewComplaint.status),
      };
    }

    if (nextStatus !== "SUBMITTED") {
      const finishedComplaint = await complaintRepository.finishProcessing(
        complaint._id,
        nextStatus,
      );

      return {
        complaintId: finishedComplaint.complaintId,
        status: finishedComplaint.status,
        needsClarification: false,
        clarificationQuestions: [],
        message: this.getPublicMessage(finishedComplaint.status),
      };
    }

    const processedComplaint =
      await this.processAllowedComplaint(claimedComplaint);

    return {
      complaintId: processedComplaint.complaintId,
      status: processedComplaint.status,
      needsClarification: Boolean(
        processedComplaint.aiExtractedData?.needsClarification,
      ),
      clarificationQuestions:
        processedComplaint.aiExtractedData?.clarificationQuestions || [],
      message: this.getPublicMessage(processedComplaint.status),
    };
  }
}

export default new ComplaintService();
