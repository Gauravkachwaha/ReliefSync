import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Crosshair, MapPin, Send, X } from "lucide-react";
import { FieldGroup, Textarea, Input, Button, CopyField, InlineAlert, PageHeader } from "../../components/ui";
import { useSubmitComplaint } from "../../hooks/api/usePublic";
import { useToast } from "../../context/toastState";
import { MAX_TEXT, validateReport } from "../../utils/reportValidation";
import { getCurrentPosition } from "../../utils/geolocation";

const DRAFT_KEY = "reliefsync:report-draft";
const readDraft = () => {
  try {
    return JSON.parse(sessionStorage.getItem(DRAFT_KEY)) || null;
  } catch {
    return null;
  }
};

const OUTCOMES = {
  DUPLICATE: { tone: "warning", title: "This looks like a report we already have", fallback: "We matched it to an existing report, so responders are not alerted twice. Use the tracking details below." },
  REVIEW_REQUIRED: { tone: "warning", title: "A person will review your report", fallback: "Your report is saved and is being checked by our team before it is sent on." },
  BLOCKED: { tone: "warning", title: "Your report needs a closer look", fallback: "Your report is saved. A team member will review it." },
};

export default function ReportComplaint() {
  const [draft] = useState(readDraft);
  const [text, setText] = useState(draft?.text || "");
  const [location, setLocation] = useState(draft?.location || "");
  const [restored, setRestored] = useState(Boolean(draft?.text));
  const [touched, setTouched] = useState({});
  const [result, setResult] = useState(null);
  // Opt-in only: nothing is read until the person presses the button.
  const [coords, setCoords] = useState(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const submit = useSubmitComplaint();
  const toast = useToast();

  // Keep the draft while the person types so a failed send or a refresh loses nothing.
  useEffect(() => {
    if (result) return;
    if (text || location) sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ text, location }));
    else sessionStorage.removeItem(DRAFT_KEY);
  }, [text, location, result]);

  const shareLocation = async () => {
    setLocating(true);
    setLocationError("");
    try {
      setCoords(await getCurrentPosition());
    } catch (err) {
      setLocationError(err.message);
    } finally {
      setLocating(false);
    }
  };

  const errors = validateReport({ text, location });
  const shown = (field) => (touched[field] ? errors[field] : undefined);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setTouched({ text: true, location: true });
    if (Object.keys(errors).length > 0) return;

    try {
      const res = await submit.mutateAsync({ text, locationHint: location.trim() || undefined, sourceType: "TEXT", coords });
      if (res.success) {
        sessionStorage.removeItem(DRAFT_KEY);
        setResult(res.data || res);
        setText("");
        setLocation("");
        setTouched({});
        setRestored(false);
        setCoords(null);
      } else {
        toast.error("We could not send your report", res.message);
      }
    } catch (err) {
      // The text stays in the form (and in the draft) so it can be sent again.
      toast.error("We could not send your report", `${err.message} Your text is still here, so you can try again.`);
    }
  };

  if (result) {
    const outcome = OUTCOMES[result.status];
    return (
      <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <PageHeader eyebrow="Report an emergency" title="Your report is in" description="Save the details below. They are the only way to follow your case." />

        <div className="flex flex-col gap-6">
          {outcome ? (
            <InlineAlert tone={outcome.tone} title={outcome.title}>
              {result.message || outcome.fallback}
            </InlineAlert>
          ) : (
            <InlineAlert tone="success" title="Your report was received and is being sent to verified NGOs.">
              {result.message}
            </InlineAlert>
          )}

          <section className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-5 sm:p-6">
            <CopyField label="Complaint ID" value={result.complaintId} />
            {result.trackingToken && <CopyField label="Private tracking token" value={result.trackingToken} />}
            <InlineAlert tone="warning" title="Save these now">
              The tracking token is shown only once and we cannot recover it for you. Anyone with it can see your case.
            </InlineAlert>
          </section>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Link
              to={`/track?id=${encodeURIComponent(result.complaintId)}`}
              className="inline-flex min-h-11 items-center justify-center rounded-pill bg-ink px-5 text-sm font-semibold text-canvas hover:bg-ink-secondary"
            >
              Go to tracking
            </Link>
            <Button variant="secondary" onClick={() => setResult(null)}>
              File another report
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl flex-1 px-4 pb-0 pt-8 sm:px-6 sm:py-12">
      <PageHeader
        eyebrow="Report an emergency"
        title="What is happening?"
        description="Describe the situation in English or Hindi (हिंदी में भी लिख सकते हैं). Include how many people are affected, any injuries and the nearest landmark."
      />

      {restored && (
        <InlineAlert tone="info" className="mb-5" title="We restored the report you were writing.">
          <button
            type="button"
            className="font-semibold text-accent-600 underline underline-offset-2"
            onClick={() => {
              setText("");
              setLocation("");
              setRestored(false);
            }}
          >
            Start over
          </button>
        </InlineAlert>
      )}

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        <FieldGroup label="What happened" error={shown("text")} hint={!shown("text") ? `${text.trim().length} / ${MAX_TEXT} characters` : undefined}>
          <Textarea
            rows={7}
            required
            lang="en"
            placeholder="For example: Family of five stranded on the first floor, water is rising, one elderly person needs medicine."
            value={text}
            onChange={(event) => setText(event.target.value)}
            onBlur={() => setTouched((t) => ({ ...t, text: true }))}
          />
        </FieldGroup>

        <FieldGroup label="Location or landmark (optional)" error={shown("location")} hint="A street, area or nearby landmark helps responders find you.">
          <Input
            icon={MapPin}
            placeholder="e.g. Sector 4 community centre"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            onBlur={() => setTouched((t) => ({ ...t, location: true }))}
          />
        </FieldGroup>

        <div className="rounded-md border border-border bg-surface-subtle p-3.5">
          {coords ? (
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm text-ink">
                <span className="font-medium">Your location will be shared</span>{" "}
                <span className="text-ink-secondary">(accurate to about {coords.accuracyM} m). Only the NGO that takes your case and its volunteers can see it.</span>
              </p>
              <button type="button" onClick={() => setCoords(null)} aria-label="Stop sharing my location" className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-ink-secondary hover:bg-surface">
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <>
              <p className="mb-2 text-sm text-ink-secondary">
                Optional: share your exact location so the nearest team can be found. Only the NGO that takes your case and its volunteers will see it, never the public.
              </p>
              <Button variant="secondary" size="sm" loading={locating} onClick={shareLocation}>
                <Crosshair size={15} aria-hidden="true" /> Share my current location
              </Button>
              {locationError && (
                <p role="alert" className="mt-2 text-xs text-critical">
                  {locationError}
                </p>
              )}
            </>
          )}
        </div>

        <div className="sticky bottom-0 -mx-4 border-t border-border bg-canvas px-4 py-3 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
          <Button type="submit" variant="accent" full loading={submit.isPending}>
            <Send size={16} aria-hidden="true" /> Send report
          </Button>
          <p className="mt-2 text-xs text-ink-muted">No account needed. We never ask for your name.</p>
        </div>
      </form>
    </div>
  );
}
