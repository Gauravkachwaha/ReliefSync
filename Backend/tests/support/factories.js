import crypto from "node:crypto";
import bcrypt from "bcryptjs";

import Complaint from "../../src/models/Complaint.js";
import NGO from "../../src/models/NGO.js";
import NgoCaseOffer from "../../src/models/NgoCaseOffer.js";
import User from "../../src/models/User.js";
import Volunteer from "../../src/models/Volunteer.js";
import VolunteerOffer from "../../src/models/VolunteerOffer.js";
import authService from "../../src/services/authService.js";

export const DEFAULT_PASSWORD = "Password123!";
export const DEFAULT_TRACKING_TOKEN = "a".repeat(64);

let sequence = 0;
const uniqueSuffix = () => `${Date.now().toString(36)}${(sequence += 1).toString(36)}`;

const minutesFromNow = (minutes) => new Date(Date.now() + minutes * 60 * 1000);

export const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

export async function createNgo(overrides = {}) {
  const suffix = uniqueSuffix();

  return NGO.create({
    name: `Test NGO ${suffix}`,
    email: `ngo-${suffix}@example.test`,
    verificationStatus: "VERIFIED",
    supportedCategories: ["MEDICAL_SUPPORT"],
    serviceAreas: ["Lucknow"],
    ...overrides,
  });
}

export async function createUser({ role = "admin", ngo = null, password = DEFAULT_PASSWORD, ...overrides } = {}) {
  const suffix = uniqueSuffix();

  return User.create({
    name: `Test ${role} ${suffix}`,
    email: `${role}-${suffix}@example.test`,
    // Low cost factor keeps the suite fast; production uses the service's salt rounds.
    password: await bcrypt.hash(password, 4),
    role,
    ngoId: role === "super_admin" ? null : ngo?._id ?? null,
    ...overrides,
  });
}

// Creates an NGO together with one member account in the given role.
export async function createNgoMember(role = "admin", ngoOverrides = {}) {
  const ngo = await createNgo(ngoOverrides);
  const user = await createUser({ role, ngo });

  return { ngo, user };
}

export const tokenFor = (user) => authService.createAccessToken(user);

export const authHeader = (user) => ({ Authorization: `Bearer ${tokenFor(user)}` });

export async function createVolunteer({ ngo, user = null, ...overrides }) {
  const suffix = uniqueSuffix();

  return Volunteer.create({
    name: `Volunteer ${suffix}`,
    email: `volunteer-${suffix}@example.test`,
    location: "Lucknow",
    skills: ["first aid"],
    ngoId: ngo._id,
    userId: user?._id ?? null,
    ...overrides,
  });
}

// A volunteer profile linked to a volunteer login account.
export async function createVolunteerWithAccount(ngo, overrides = {}) {
  const user = await createUser({ role: "volunteer", ngo });
  const volunteer = await createVolunteer({ ngo, user, ...overrides });

  return { user, volunteer };
}

export async function createComplaint({ trackingToken = DEFAULT_TRACKING_TOKEN, ...overrides } = {}) {
  const suffix = uniqueSuffix();

  return Complaint.create({
    complaintId: `RS-${suffix.toUpperCase()}`,
    guestTrackingTokenHash: hashToken(trackingToken),
    originalText: "Two people injured near the main market need first aid",
    locationHint: "Lucknow",
    contentFingerprint: crypto.randomBytes(16).toString("hex"),
    category: "MEDICAL_SUPPORT",
    severity: "HIGH",
    requiredPeople: 1,
    status: "NGOS_NOTIFIED",
    ...overrides,
  });
}

export async function createNgoCaseOffer({ complaint, ngo, ...overrides }) {
  return NgoCaseOffer.create({
    complaintId: complaint._id,
    ngoId: ngo._id,
    status: "PENDING",
    expiresAt: minutesFromNow(20),
    dispatchWave: 1,
    matchScore: 50,
    ...overrides,
  });
}

export async function createVolunteerOffer({ complaint, ngo, volunteer, ...overrides }) {
  return VolunteerOffer.create({
    complaintId: complaint._id,
    ngoId: ngo._id,
    volunteerId: volunteer._id,
    status: "PENDING",
    expiresAt: minutesFromNow(15),
    ...overrides,
  });
}
