import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import Assignment from "../../src/models/Assignment.js";
import Complaint from "../../src/models/Complaint.js";
import Volunteer from "../../src/models/Volunteer.js";
import {
  authHeader,
  createComplaint,
  createNgo,
  createVolunteerOffer,
  createVolunteerWithAccount,
} from "../support/factories.js";

describe("concurrent volunteer offer acceptance", () => {
  let app;

  beforeAll(() => {
    app = createApp();
  });

  const accept = (user, offer) =>
    request(app)
      .patch(`/api/volunteer-offers/${offer._id}/respond`)
      .set(authHeader(user))
      .send({ decision: "ACCEPT" });

  const setup = async ({ requiredPeople, volunteerCount, volunteerOverrides = {} }) => {
    const ngo = await createNgo();
    const complaint = await createComplaint({
      status: "VOLUNTEER_MATCHING",
      acceptedNgoId: ngo._id,
      requiredPeople,
    });

    const people = await Promise.all(
      Array.from({ length: volunteerCount }, () =>
        createVolunteerWithAccount(ngo, volunteerOverrides),
      ),
    );

    const offers = await Promise.all(
      people.map(({ volunteer }) => createVolunteerOffer({ complaint, ngo, volunteer })),
    );

    return { ngo, complaint, people, offers };
  };

  it("never assigns more volunteers than the case requires", async () => {
    const { complaint, people, offers } = await setup({ requiredPeople: 2, volunteerCount: 5 });

    const responses = await Promise.all(
      people.map(({ user }, index) => accept(user, offers[index])),
    );

    expect(responses.filter((res) => res.status === 200)).toHaveLength(2);
    expect(responses.filter((res) => res.status === 409)).toHaveLength(3);

    const updated = await Complaint.findById(complaint._id);
    expect(updated.assignedPeopleCount).toBe(2);
    expect(updated.status).toBe("FULLY_ASSIGNED");
    expect(await Assignment.countDocuments({ complaintId: complaint._id })).toBe(2);
  });

  it("releases the workload slot of a volunteer who loses the race", async () => {
    const { people, offers } = await setup({ requiredPeople: 1, volunteerCount: 3 });

    const responses = await Promise.all(
      people.map(({ user }, index) => accept(user, offers[index])),
    );

    const loserIndexes = responses
      .map((res, index) => (res.status === 409 ? index : null))
      .filter((index) => index !== null);

    expect(loserIndexes).toHaveLength(2);

    for (const index of loserIndexes) {
      const volunteer = await Volunteer.findById(people[index].volunteer._id);
      expect(volunteer.currentActiveAssignments).toBe(0);
    }
  });

  it("does not exceed a volunteer's own capacity", async () => {
    const ngo = await createNgo();
    const { user, volunteer } = await createVolunteerWithAccount(ngo, {
      maxActiveAssignments: 1,
    });

    const complaints = await Promise.all(
      [1, 2].map(() =>
        createComplaint({ status: "VOLUNTEER_MATCHING", acceptedNgoId: ngo._id, requiredPeople: 1 }),
      ),
    );
    const offers = await Promise.all(
      complaints.map((complaint) => createVolunteerOffer({ complaint, ngo, volunteer })),
    );

    const responses = await Promise.all(offers.map((offer) => accept(user, offer)));

    expect(responses.map((res) => res.status).sort()).toEqual([200, 409]);
    expect((await Volunteer.findById(volunteer._id)).currentActiveAssignments).toBe(1);
  });
});
