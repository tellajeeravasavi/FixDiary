import { Router } from "express";
import mongoose from "mongoose";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { requireAuth } from "../middleware/requireAuth.js";
import Fix from "../models/Fix.js";
import { createFingerprint } from "../utils/fingerprint.js";

const router = Router();
const EDITABLE_FIELDS = ["title", "errorMessage", "solution", "tags", "deadEnds"];
const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from",
  "in", "is", "it", "of", "on", "or", "that", "the", "this", "to", "with"
]);

function badRequest(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function validateBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw badRequest("Request body must be an object");
  }
}

function getFixFields(body, { partial = false } = {}) {
  validateBody(body);
  if (Object.keys(body).some((field) => !EDITABLE_FIELDS.includes(field))) {
    throw badRequest("Request contains an unsupported field");
  }
  const fields = {};
  for (const field of EDITABLE_FIELDS) {
    if (Object.hasOwn(body, field)) fields[field] = body[field];
  }
  if (!partial && ["title", "errorMessage", "solution"].some((field) => !Object.hasOwn(fields, field))) {
    throw badRequest("Title, errorMessage, and solution are required");
  }
  if (Object.hasOwn(fields, "errorMessage")) {
    if (typeof fields.errorMessage !== "string" || !fields.errorMessage.trim()) {
      throw badRequest("errorMessage must be a non-empty string");
    }
    fields.fingerprint = createFingerprint(fields.errorMessage);
  }
  if (Object.hasOwn(fields, "title") && (typeof fields.title !== "string" || !fields.title.trim())) {
    throw badRequest("title must be a non-empty string");
  }
  if (Object.hasOwn(fields, "solution") && typeof fields.solution !== "string") {
    throw badRequest("solution must be a string");
  }
  for (const field of ["tags", "deadEnds"]) {
    if (Object.hasOwn(fields, field) && (!Array.isArray(fields[field]) || fields[field].some((item) => typeof item !== "string"))) {
      throw badRequest(`${field} must be an array of strings`);
    }
  }
  if (partial && Object.keys(fields).length === 0) {
    throw badRequest("Provide at least one editable field");
  }
  return fields;
}

function getWords(value) {
  return new Set(
    value.toLowerCase().match(/[\p{L}\p{N}_-]+/gu)?.filter((word) => word.length > 1 && !STOP_WORDS.has(word)) ?? []
  );
}

function getFeedbackSummary(fix, userId) {
  const feedback = fix.feedback ?? [];
  const worked = feedback.filter((entry) => entry.value === "worked").length;
  const didntWork = feedback.filter((entry) => entry.value === "didntWork").length;
  return {
    worked,
    didntWork,
    net: worked - didntWork,
    mine: feedback.find((entry) => entry.user.toString() === userId)?.value ?? null
  };
}

function serializeFix(fix, userId) {
  const result = fix.toObject();
  delete result.feedback;
  const feedbackSummary = getFeedbackSummary(fix, userId);
  return {
    ...result,
    isOwner: String(result.owner) === String(userId),
    feedbackSummary: { worked: feedbackSummary.worked, didntWork: feedbackSummary.didntWork },
    myFeedback: feedbackSummary.mine
  };
}

function summarizeFix(fix, queryWords, queryFingerprint, userId) {
  const searchableText = [fix.title, fix.errorMessage, ...fix.tags].join(" ");
  const matchingWords = [...getWords(searchableText)].filter((word) => queryWords.has(word));
  const summary = getFeedbackSummary(fix, userId);

  return {
    ...serializeFix(fix, userId),
    matchingWords,
    exactMatch: fix.fingerprint === queryFingerprint,
    netFeedback: summary.net
  };
}

router.use(requireAuth);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const fields = getFixFields(req.body);
    const fix = await Fix.create({ ...fields, owner: req.userId });
    res.status(201).json({ fix: serializeFix(fix, req.userId) });
  })
);

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const fields = getFixFields(req.body, { partial: true });
    const fix = await Fix.findOneAndUpdate(
      { _id: req.params.id, owner: req.userId },
      { $set: fields },
      { new: true, runValidators: true }
    );
    if (!fix) {
      return res.status(404).json({ error: "Fix not found" });
    }
    return res.status(200).json({ fix: serializeFix(fix, req.userId) });
  })
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const fix = await Fix.findOneAndDelete({ _id: req.params.id, owner: req.userId });
    if (!fix) {
      return res.status(404).json({ error: "Fix not found" });
    }
    return res.status(204).end();
  })
);

router.get(
  "/search",
  asyncHandler(async (req, res) => {
    const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (!query || query.length > 10000) {
      throw badRequest("A query between 1 and 10000 characters is required");
    }

    const queryWords = getWords(query);
    const queryFingerprint = createFingerprint(query);
    const wordPatterns = [...queryWords].map((word) => new RegExp(
      word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "i"
    ));
    const candidates = await Fix.find({
      $or: [
        { fingerprint: queryFingerprint },
        ...wordPatterns.flatMap((pattern) => [
          { title: pattern },
          { errorMessage: pattern },
          { tags: pattern }
        ])
      ]
    });

    const fixes = candidates
      .map((fix) => summarizeFix(fix, queryWords, queryFingerprint, req.userId))
      .filter((fix) => fix.exactMatch || fix.matchingWords.length > 0)
      .sort((a, b) =>
        Number(b.exactMatch) - Number(a.exactMatch) ||
        b.matchingWords.length - a.matchingWords.length ||
        b.netFeedback - a.netFeedback ||
        b.updatedAt - a.updatedAt
      );

    return res.status(200).json({ fixes });
  })
);

router.put(
  "/:id/feedback",
  asyncHandler(async (req, res) => {
    validateBody(req.body);
    const { value } = req.body;
    if (value !== null && value !== "worked" && value !== "didntWork") {
      throw badRequest('value must be "worked", "didntWork", or null to undo feedback');
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ error: "Fix not found" });
    }
    const userId = new mongoose.Types.ObjectId(req.userId);
    const currentEntries = {
      $filter: {
        input: { $ifNull: ["$feedback", []] },
        as: "entry",
        cond: { $ne: ["$$entry.user", userId] }
      }
    };
    const nextEntries = value === null
      ? currentEntries
      : { $concatArrays: [currentEntries, [{ user: userId, value }]] };
    const fix = await Fix.findByIdAndUpdate(
      req.params.id,
      [{ $set: { feedback: nextEntries } }],
      { new: true }
    );

    if (!fix) {
      return res.status(404).json({ error: "Fix not found" });
    }
    return res.status(200).json({ fix: serializeFix(fix, req.userId) });
  })
);

export default router;
