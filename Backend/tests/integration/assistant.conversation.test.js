import { describe, expect, it } from "vitest";

import AssistantConversation, { ASSISTANT_MAX_MESSAGES } from "../../src/models/AssistantConversation.js";
import assistantConversationRepository from "../../src/repositories/assistantConversationRepository.js";
import { createNgoMember } from "../support/factories.js";

function turn(index) {
  return [
    { role: "user", content: `question ${index}` },
    { role: "assistant", content: `answer ${index}` },
  ];
}

describe("assistant conversation storage", () => {
  it("keeps only the newest messages when the cap is exceeded", async () => {
    const { ngo, user } = await createNgoMember("admin");
    const conversation = await assistantConversationRepository.create({ ngoId: ngo._id, userId: user._id });

    for (let index = 0; index < 13; index += 1) {
      await assistantConversationRepository.appendTurn({
        id: conversation._id,
        ngoId: ngo._id,
        userId: user._id,
        messages: turn(index),
      });
    }

    const stored = await AssistantConversation.findById(conversation._id).lean();
    expect(stored.messages).toHaveLength(ASSISTANT_MAX_MESSAGES);
    expect(stored.messages[0].content).toBe("question 3");
    expect(stored.messages.at(-1).content).toBe("answer 12");
  });

  it("returns a conversation only to its own user and NGO", async () => {
    const { ngo, user } = await createNgoMember("admin");
    const other = await createNgoMember("admin");
    const conversation = await assistantConversationRepository.create({ ngoId: ngo._id, userId: user._id });

    expect(await assistantConversationRepository.findOwned({ id: conversation._id, ngoId: ngo._id, userId: user._id })).not.toBeNull();
    expect(await assistantConversationRepository.findOwned({ id: conversation._id, ngoId: other.ngo._id, userId: other.user._id })).toBeNull();
    expect(await assistantConversationRepository.findOwned({ id: conversation._id, ngoId: ngo._id, userId: other.user._id })).toBeNull();
  });

  it("expires conversations through a TTL index on expiresAt", () => {
    const indexes = AssistantConversation.schema.indexes();

    expect(indexes).toContainEqual([{ expiresAt: 1 }, { expireAfterSeconds: 0 }]);
  });
});
