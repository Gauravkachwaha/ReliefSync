import nodemailer from "nodemailer";
import { logger } from "../utils/logger.js";

let transporter = null;

const getTransporter = () => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });
  }
  return transporter;
};

class EmailService {
  // Real SMTP is configured. Outside production the console fallback also counts,
  // so recovery links are readable in the server log during development.
  isDeliveryAvailable() {
    const user = process.env.EMAIL_USER;
    const pass = process.env.EMAIL_PASS;
    const configured = user && pass && !user.includes("example") && !pass.includes("password");

    return Boolean(configured) || process.env.NODE_ENV !== "production";
  }

  async sendPasswordResetEmail(to, link, ttlMinutes) {
    return this.sendEmail(
      to,
      "Reset your ReliefSync AI password",
      `Someone asked to reset the password for this account.\n\nOpen this link within ${ttlMinutes} minutes to choose a new password:\n${link}\n\nIf this was not you, ignore this email. Your password will not change.`,
    );
  }

  async sendEmailVerificationEmail(to, link, ttlHours) {
    return this.sendEmail(
      to,
      "Confirm your ReliefSync AI email address",
      `Confirm this email address for your ReliefSync AI account by opening the link within ${ttlHours} hours:\n${link}\n\nIf you did not expect this, you can ignore it.`,
    );
  }

  // Checks the SMTP connection/credentials without sending anything.
  // Throws with the underlying SMTP error when the connection is broken.
  async verifyConnection() {
    const user = process.env.EMAIL_USER;
    const pass = process.env.EMAIL_PASS;

    if (!user || !pass || user.includes("example") || pass.includes("password")) {
      throw new Error(
        "EMAIL_USER / EMAIL_PASS not configured — emails will use the console fallback.",
      );
    }

    await getTransporter().verify();
    return true;
  }

  // throwOnFailure: used by the notification outbox worker, which needs a
  // real exception to trigger BullMQ retries. Unconfigured SMTP is treated
  // as expected dev/demo behavior (console fallback, never throws) — only a
  // genuine SMTP send failure with configured credentials throws.
  async sendEmail(to, subject, text, { throwOnFailure = false } = {}) {
    const user = process.env.EMAIL_USER;
    const pass = process.env.EMAIL_PASS;

    const isConfigured =
      user && pass && !user.includes("example") && !pass.includes("password");

    if (!isConfigured) {
      console.log(`✉️ [Console Email Fallback] To: ${to}\nSubject: ${subject}\nBody: ${text}\n`);
      return true;
    }

    try {
      const client = getTransporter();
      await client.sendMail({
        from: `"ReliefSync AI" <${user}>`,
        to,
        subject,
        text,
      });
      logger.info("✅ Email sent successfully");
      return true;
    } catch (err) {
      logger.warn({ err: err.message }, "⚠️ SMTP Email delivery failed");

      if (throwOnFailure) {
        throw err;
      }

      console.log(`✉️ [Console Email Fallback] To: ${to}\nSubject: ${subject}\nBody: ${text}\n`);
      return true;
    }
  }

  // this is for the urgency email sending (critical alert to ngo)

  async sendCriticalNeedAlert(need, ngoEmail) {
    const text = `
🚨 CRITICAL NEED ALERT

Title: ${need.title}
Priority: ${need.priority.toUpperCase()}

Location: ${need.extractedData?.location || "Not specified"}
Affected People: ${need.extractedData?.affectedPeople || "Unknown"}

Required Skills: ${need.extractedData?.requiredSkills?.join(", ") || "None"}

Please check the dashboard immediately and take action.

This is an automated alert from ReliefSync AI.
    `;
    // from is decided always
    return await this.sendEmail(ngoEmail, `🚨 CRITICAL: ${need.title}`, text);
  }

  // Assignment Alert to Volunteer
  async sendAssignmentAlert(volunteerEmail, needTitle) {
    const text = `
New Assignment Assigned to You

Task: ${needTitle}

Please login to ReliefSync AI and check your assignments.

Thank you for your support!
ReliefSync AI Team
    `;

    return await this.sendEmail(
      volunteerEmail,
      `New Assignment: ${needTitle}`,
      text,
    );
  }

  // Incident Offer Alert to NGO Admin
  async sendIncidentOfferAlert(ngoEmail, complaint) {
    const text = `
🚨 NEW INCIDENT ROUTED TO YOUR NGO

A new emergency complaint has been routed to your NGO by the ReliefSync AI engine.

Complaint ID: ${complaint.complaintId}
Category: ${complaint.category || "General"}
Severity: ${complaint.severity || "Medium"}
Location Landmark: ${complaint.locationHint || "General"}

AI Case Summary:
"${complaint.aiExtractedData?.summary || complaint.originalText || "No summary available."}"

Please log in to your NGO Dashboard immediately to accept or decline this case offer before it expires.

Thank you,
ReliefSync AI Team
    `;

    return await this.sendEmail(
      ngoEmail,
      `🚨 Urgent Case Offer: ${complaint.complaintId}`,
      text
    );
  }

  // Volunteer Case Offer Alert
  async sendVolunteerOfferAlert(volunteerEmail, complaint) {
    const text = `
🚨 NEW EMERGENCY ASSIGNMENT OFFER

You have received a new emergency response offer from your NGO.

Incident ID: ${complaint.complaintId}
Category: ${complaint.category || "General Support"}
Severity: ${complaint.severity || "Medium"}
Location Landmark: ${complaint.locationHint || "General"}

AI Incident Summary:
"${complaint.aiExtractedData?.summary || complaint.originalText || "No summary available."}"

Please log in to your Volunteer Portal immediately to accept or decline this offer before it expires.

Thank you for your service!
ReliefSync AI Team
    `;

    return await this.sendEmail(
      volunteerEmail,
      `🚨 Urgent Job Offer: ${complaint.complaintId}`,
      text
    );
  }
}

export default new EmailService();
