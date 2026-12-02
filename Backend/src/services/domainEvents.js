import eventBus from "./eventBus.js";

// Mongoose plugin: publishes a live event when a document is created or
// updated through save() or findOneAndUpdate(). Hooking the models covers every
// code path (API requests, services and worker sweeps) without touching them.
//
//   schema.plugin(publishesEvents, {
//     onCreate: (doc) => event | null,
//     onUpdate: (doc) => event | null,
//   });
//
// Publishing is fire-and-forget: it never delays or fails the write.
export function publishesEvents(schema, { onCreate, onUpdate } = {}) {
  const fire = (build, doc) => {
    if (!build || !doc) return;
    try {
      const event = build(doc);
      if (event) void eventBus.publish(event);
    } catch {
      // Event building must never break a database write.
    }
  };

  schema.pre("save", function markNew() {
    this.$locals.publishWasNew = this.isNew;
  });

  schema.post("save", function afterSave(doc) {
    fire(doc.$locals.publishWasNew ? onCreate : onUpdate, doc);
  });

  schema.post("findOneAndUpdate", function afterUpdate(doc) {
    fire(onUpdate, doc);
  });
}

const id = (value) => (value?._id ? String(value._id) : value ? String(value) : null);

export const ngoOfferEvents = {
  onCreate: (offer) => ({ type: "offer.created", data: { offerId: id(offer), status: offer.status }, audience: { ngoIds: [id(offer.ngoId)] } }),
  onUpdate: (offer) =>
    offer.status === "EXPIRED"
      ? { type: "offer.expired", data: { offerId: id(offer) }, audience: { ngoIds: [id(offer.ngoId)] } }
      : null,
};

export const volunteerOfferEvents = {
  onCreate: (offer) => ({ type: "offer.created", data: { offerId: id(offer), status: offer.status }, audience: { volunteerIds: [id(offer.volunteerId)] } }),
  onUpdate: (offer) =>
    offer.status === "EXPIRED"
      ? { type: "offer.expired", data: { offerId: id(offer) }, audience: { volunteerIds: [id(offer.volunteerId)] } }
      : null,
};

const assignmentEvent = (assignment) => ({
  type: "assignment.updated",
  data: { assignmentId: id(assignment), status: assignment.status },
  audience: { ngoIds: [id(assignment.ngoId)], volunteerIds: [id(assignment.volunteerId)] },
});
export const assignmentEvents = { onCreate: assignmentEvent, onUpdate: assignmentEvent };

export const escalationEvents = {
  onCreate: (escalation) => ({ type: "escalation.opened", data: { escalationId: id(escalation), reason: escalation.reason }, audience: { superAdmin: true } }),
};

const complaintEvent = (complaint) => ({
  type: "complaint.status_changed",
  data: { complaintId: id(complaint), status: complaint.status },
  audience: { ngoIds: [id(complaint.acceptedNgoId)], superAdmin: true },
});
export const complaintEvents = { onCreate: complaintEvent, onUpdate: complaintEvent };

// Bulk writes (bulkWrite, updateMany) skip Mongoose document hooks, so the code
// that performs them announces the change itself.
export const announceOffersCreated = (ngoIds, complaintId) =>
  Promise.all(
    [...new Set((ngoIds || []).map(String))].map((ngoId) =>
      eventBus.publish({ type: "offer.created", data: { complaintId: id(complaintId) }, audience: { ngoIds: [ngoId] } }),
    ),
  );

export const announceOffersClosed = (type, ngoIds, complaintId = null) =>
  Promise.all(
    [...new Set((ngoIds || []).map(String))].map((ngoId) =>
      eventBus.publish({ type, data: { complaintId: id(complaintId) }, audience: { ngoIds: [ngoId] } }),
    ),
  );
