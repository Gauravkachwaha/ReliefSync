import React, { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Eye, EyeOff, Search, Star } from "lucide-react";
import { Badge, Button, FieldGroup, Input, InlineAlert, KeyValue, PageHeader, Textarea } from "../../components/ui";
import { ComplaintTimeline, SeverityBadge } from "../../components/domain";
import { useSubmitClarification, useSubmitFeedback, useTrackComplaint } from "../../hooks/api/usePublic";
import { useToast } from "../../context/toastState";
import { SIDE_STATES, citizenStatusLabel } from "../../utils/complaintStages";
import { humanizeStatus } from "../../utils/severity";

const formatDate = (value) =>
  value ? new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

function RatingInput({ value, onChange }) {
  return (
    <div role="radiogroup" aria-label="Rating" className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n > 1 ? "s" : ""}`}
          onClick={() => onChange(n)}
          className="inline-flex h-11 w-11 items-center justify-center rounded-md text-high hover:bg-surface-subtle"
        >
          <Star size={22} aria-hidden="true" fill={value >= n ? "currentColor" : "none"} />
        </button>
      ))}
    </div>
  );
}

export default function TrackComplaint() {
  const [params] = useSearchParams();
  const [complaintId, setComplaintId] = useState((params.get("id") || "").toUpperCase());
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [tracked, setTracked] = useState(null);
  const [lookupError, setLookupError] = useState("");
  const [rating, setRating] = useState(5);
  const [comments, setComments] = useState("");
  const [answer, setAnswer] = useState("");
  const track = useTrackComplaint();
  const feedback = useSubmitFeedback();
  const clarify = useSubmitClarification();
  const toast = useToast();

  const lookup = async () => {
    setLookupError("");
    try {
      const res = await track.mutateAsync({ complaintId, token });
      if (res.success && res.data) {
        setTracked(res.data);
        return true;
      }
      setLookupError(res.message || "We could not find that report.");
    } catch (err) {
      setLookupError(err.status === 401 || err.status === 404 ? "That ID and token do not match a report. Check both and try again." : err.message);
    }
    return false;
  };

  const handleTrack = (event) => {
    event.preventDefault();
    setTracked(null);
    lookup();
  };

  const handleClarify = async (event) => {
    event.preventDefault();
    try {
      await clarify.mutateAsync({ complaintId: tracked.complaintId, token, additionalText: answer });
      toast.success("Thank you", "Your answer was added and your report is being processed again.");
      setAnswer("");
      await lookup();
    } catch (err) {
      toast.error("We could not send your answer", err.message);
    }
  };

  const handleFeedback = async (event) => {
    event.preventDefault();
    try {
      const res = await feedback.mutateAsync({ complaintId: tracked.complaintId, token, rating, comments });
      if (res.success) {
        toast.success("Thank you for your feedback");
        setTracked((prev) => ({ ...prev, feedback: res.data.feedback }));
        setComments("");
      }
    } catch (err) {
      toast.error("We could not send your feedback", err.message);
    }
  };

  const side = tracked ? SIDE_STATES[tracked.status] : null;
  const showClarification = tracked?.status === "NEEDS_CLARIFICATION";

  return (
    <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
      <PageHeader eyebrow="Track a report" title="Where is my report?" description="Enter the complaint ID and private tracking token you saved when you reported." />

      <form onSubmit={handleTrack} className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 sm:p-6">
        <FieldGroup label="Complaint ID">
          <Input
            required
            className="font-mono uppercase"
            placeholder="RS-XXXXXXXXXXXX"
            autoComplete="off"
            spellCheck={false}
            value={complaintId}
            onChange={(event) => setComplaintId(event.target.value.trim().toUpperCase())}
          />
        </FieldGroup>
        <FieldGroup label="Private tracking token" error={lookupError}>
          {(fieldProps) => (
            <div className="relative">
              <Input
                {...fieldProps}
                required
                type={showToken ? "text" : "password"}
                className="pr-12 font-mono"
                placeholder="Paste your tracking token"
                autoComplete="off"
                spellCheck={false}
                value={token}
                onChange={(event) => setToken(event.target.value.trim())}
              />
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                aria-label={showToken ? "Hide token" : "Show token"}
                aria-pressed={showToken}
                className="absolute right-1 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md text-ink-secondary hover:bg-surface-subtle"
              >
                {showToken ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              </button>
            </div>
          )}
        </FieldGroup>
        <Button type="submit" variant="primary" loading={track.isPending} className="self-start">
          <Search size={16} aria-hidden="true" /> Check status
        </Button>
      </form>

      {tracked && (
        <section aria-labelledby="case-heading" className="mt-8 flex flex-col gap-6">
          <div>
            <div className="eyebrow mb-1">Case</div>
            <h2 id="case-heading" className="font-mono text-xl">
              {tracked.complaintId}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge status={tracked.status} label={citizenStatusLabel(tracked.status)} />
              <SeverityBadge severity={tracked.severity} />
              <span className="text-sm text-ink-muted">Filed {formatDate(tracked.createdAt)} · Updated {formatDate(tracked.updatedAt)}</span>
            </div>
          </div>

          {side && (
            <InlineAlert tone={side.tone} title={side.title}>
              {side.body}
            </InlineAlert>
          )}

          {showClarification && (
            <form onSubmit={handleClarify} className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
              {tracked.clarificationQuestions?.length > 0 && (
                <ul
                  aria-label="Questions about your report"
                  lang={tracked.clarificationLanguage === "hi" ? "hi" : "en"}
                  className="list-disc space-y-1 pl-5 text-sm text-ink-secondary"
                >
                  {tracked.clarificationQuestions.map((question) => (
                    <li key={question}>{question}</li>
                  ))}
                </ul>
              )}
              <FieldGroup label="Your answer" hint="Add anything that helps: where you are, how many people, what is needed.">
                <Textarea required rows={4} maxLength={2000} value={answer} onChange={(event) => setAnswer(event.target.value)} />
              </FieldGroup>
              <Button type="submit" variant="accent" loading={clarify.isPending} className="self-start">
                Send answer
              </Button>
            </form>
          )}

          <div className="rounded-lg border border-border bg-surface p-5 sm:p-6">
            <h3 className="eyebrow mb-4">Progress</h3>
            <ComplaintTimeline status={tracked.status} />
          </div>

          {tracked.summary && (
            <div>
              <h3 className="eyebrow mb-1.5">Summary of your report</h3>
              <p className="text-sm text-ink-secondary">{tracked.summary}</p>
              <p className="mt-1 text-xs text-ink-muted">Written automatically to help responders; it may not be perfect.</p>
            </div>
          )}

          <KeyValue
            columns={2}
            items={[
              { label: "Type of help", value: tracked.category ? humanizeStatus(tracked.category) : null },
              { label: "People needed", value: tracked.requiredPeople ? `${tracked.requiredPeople} (${tracked.assignedPeopleCount || 0} assigned)` : null },
              { label: "Skills needed", value: tracked.requiredSkills?.length ? tracked.requiredSkills.map(humanizeStatus).join(", ") : null },
              { label: "Location you gave", value: tracked.locationHint },
            ]}
          />

          {tracked.status === "RESOLVED" && (
            <div className="rounded-lg border border-border bg-surface p-5 sm:p-6">
              <h3 className="text-base font-semibold mb-3">How did we do?</h3>
              {tracked.feedback?.rating ? (
                <InlineAlert tone="success" title="Thank you, your feedback is recorded.">
                  {tracked.feedback.rating} of 5 stars{tracked.feedback.comments ? ` · "${tracked.feedback.comments}"` : ""}
                </InlineAlert>
              ) : (
                <form onSubmit={handleFeedback} className="flex flex-col gap-3">
                  <RatingInput value={rating} onChange={setRating} />
                  <FieldGroup label="Comments (optional)">
                    <Input value={comments} maxLength={1000} onChange={(event) => setComments(event.target.value)} placeholder="Was the response quick and respectful?" />
                  </FieldGroup>
                  <Button type="submit" loading={feedback.isPending} className="self-start">
                    Send feedback
                  </Button>
                </form>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
