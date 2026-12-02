import React, { useEffect, useState } from "react";
import { Button, DetailSkeleton, ErrorState, FieldGroup, InlineAlert, Input, PageHeader } from "../../components/ui";
import { StatusBadge } from "../../components/domain";
import { useNgoProfile, useUpdateNgoProfile } from "../../hooks/api/useNgo";
import { useToast } from "../../context/toastState";
import { getFieldErrors } from "../../services/api";
import { CATEGORIES } from "../../utils/categories";
import { getCurrentPosition } from "../../utils/geolocation";
import { Crosshair } from "lucide-react";

const toList = (value) => value.split(",").map((a) => a.trim()).filter(Boolean);
const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
// Stored as GeoJSON [lng, lat]; the form edits latitude and longitude as text.
const centerOf = (ngo) => {
  const [lng, lat] = ngo?.serviceCenter?.coordinates || [];
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat: String(lat), lng: String(lng) } : { lat: "", lng: "" };
};

const Section = ({ title, description, children }) => (
  <section className="grid gap-4 border-t border-border py-6 first:border-0 first:pt-0 md:grid-cols-[14rem_1fr] md:gap-8">
    <div>
      <h2 className="text-base font-semibold font-sans">{title}</h2>
      {description && <p className="mt-1 text-sm text-ink-secondary">{description}</p>}
    </div>
    <div className="flex flex-col gap-4">{children}</div>
  </section>
);

export default function Settings() {
  const { data: ngo, isLoading, isError, error, refetch } = useNgoProfile();
  const update = useUpdateNgoProfile();
  const toast = useToast();

  const [categories, setCategories] = useState([]);
  const [areas, setAreas] = useState("");
  const [maxCases, setMaxCases] = useState("");
  const [autoDispatch, setAutoDispatch] = useState(false);
  const [sla, setSla] = useState("");
  const [center, setCenter] = useState({ lat: "", lng: "" });
  const [radius, setRadius] = useState("");
  const [locating, setLocating] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");

  // Load the saved values from the backend; nothing here is a made-up default.
  useEffect(() => {
    if (!ngo) return;
    setCategories(ngo.supportedCategories || []);
    setAreas((ngo.serviceAreas || []).join(", "));
    setMaxCases(String(ngo.capacityConfig?.maxConcurrentCases ?? ""));
    setAutoDispatch(Boolean(ngo.capacityConfig?.autoDispatchEnabled));
    setSla(String(ngo.responseSlaMinutes ?? ""));
    setCenter(centerOf(ngo));
    setRadius(ngo.serviceRadiusKm ? String(ngo.serviceRadiusKm) : "");
  }, [ngo]);

  const toggleCat = (value) => setCategories((prev) => (prev.includes(value) ? prev.filter((c) => c !== value) : [...prev, value]));

  const dirty =
    Boolean(ngo) &&
    (!sameSet(categories, ngo.supportedCategories || []) ||
      areas.trim() !== (ngo.serviceAreas || []).join(", ") ||
      Number(maxCases) !== (ngo.capacityConfig?.maxConcurrentCases ?? 0) ||
      autoDispatch !== Boolean(ngo.capacityConfig?.autoDispatchEnabled) ||
      Number(sla) !== (ngo.responseSlaMinutes ?? 0) ||
      center.lat !== centerOf(ngo).lat ||
      center.lng !== centerOf(ngo).lng ||
      radius !== (ngo.serviceRadiusKm ? String(ngo.serviceRadiusKm) : ""));

  const reset = () => {
    setCategories(ngo.supportedCategories || []);
    setAreas((ngo.serviceAreas || []).join(", "));
    setMaxCases(String(ngo.capacityConfig?.maxConcurrentCases ?? ""));
    setAutoDispatch(Boolean(ngo.capacityConfig?.autoDispatchEnabled));
    setSla(String(ngo.responseSlaMinutes ?? ""));
    setCenter(centerOf(ngo));
    setRadius(ngo.serviceRadiusKm ? String(ngo.serviceRadiusKm) : "");
    setFieldErrors({});
    setFormError("");
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setFieldErrors({});
    setFormError("");
    if (categories.length === 0) {
      setFieldErrors({ supportedCategories: "Choose at least one type of help." });
      return;
    }
    const hasCenter = center.lat.trim() !== "" || center.lng.trim() !== "";
    const lat = Number(center.lat);
    const lng = Number(center.lng);
    if (hasCenter && !(Number.isFinite(lat) && lat >= -90 && lat <= 90 && Number.isFinite(lng) && lng >= -180 && lng <= 180)) {
      setFieldErrors({ serviceCenter: "Enter a latitude from -90 to 90 and a longitude from -180 to 180, or leave both empty." });
      return;
    }
    const hadCenter = centerOf(ngo).lat !== "";

    try {
      await update.mutateAsync({
        ...(hasCenter ? { serviceCenter: { latitude: lat, longitude: lng } } : hadCenter ? { serviceCenter: null } : {}),
        ...(radius.trim() !== "" && { serviceRadiusKm: Number(radius) }),
        supportedCategories: categories,
        serviceAreas: toList(areas),
        capacityConfig: { maxConcurrentCases: Number(maxCases), autoDispatchEnabled: autoDispatch },
        responseSlaMinutes: Number(sla),
      });
      toast.success("Settings saved", "New cases will be routed using these settings.");
    } catch (err) {
      const errors = getFieldErrors(err);
      setFieldErrors(errors);
      setFormError(Object.keys(errors).length ? "Please fix the highlighted fields." : err.message);
    }
  };

  if (isLoading) {
    return (
      <div>
        <PageHeader eyebrow="Settings" title="Routing settings" />
        <DetailSkeleton rows={6} />
      </div>
    );
  }
  if (isError) return <ErrorState message={error?.message || "We could not load your NGO profile."} onRetry={refetch} />;

  return (
    <div className="max-w-4xl pb-24">
      <PageHeader eyebrow="Settings" title="Routing settings" description={`Control which cases are offered to ${ngo?.name || "your organisation"} and how many you can take on.`} />

      {ngo.verificationStatus !== "VERIFIED" && (
        <InlineAlert tone="warning" title="Your organisation is not verified yet" className="mb-6">
          You will not be offered cases until the platform team verifies you. Current status: <StatusBadge status={ngo.verificationStatus} />
        </InlineAlert>
      )}

      <form onSubmit={handleSave} noValidate>
        {formError && <InlineAlert tone="error" title="Could not save" className="mb-4">{formError}</InlineAlert>}

        <Section title="What you help with" description="Cases are only offered if their type matches.">
          <FieldGroup label="Types of help" error={fieldErrors.supportedCategories}>
            <div className="grid gap-2 sm:grid-cols-2">
              {CATEGORIES.map((c) => (
                <label key={c.value} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-border-strong px-3 text-sm has-[:checked]:border-accent-600 has-[:checked]:bg-accent-50">
                  <input type="checkbox" checked={categories.includes(c.value)} onChange={() => toggleCat(c.value)} className="h-4 w-4 accent-accent-600" />
                  {c.label}
                </label>
              ))}
            </div>
          </FieldGroup>
        </Section>

        <Section title="Where you work" description="Areas are matched against the location people give.">
          <FieldGroup label="Service areas" hint="Separate areas with commas." error={fieldErrors.serviceAreas}>
            <Input value={areas} onChange={(e) => setAreas(e.target.value)} placeholder="e.g. Sector 4, Sector 7" />
          </FieldGroup>
        </Section>

        <Section title="Service centre (optional)" description="With a centre and radius, cases that include the person's location are offered to nearer NGOs first. Without one, matching uses your service areas only.">
          <div className="grid gap-4 sm:grid-cols-2">
            <FieldGroup label="Latitude" error={fieldErrors.serviceCenter}>
              <Input inputMode="decimal" value={center.lat} onChange={(e) => setCenter((c) => ({ ...c, lat: e.target.value }))} placeholder="e.g. 28.6139" />
            </FieldGroup>
            <FieldGroup label="Longitude">
              <Input inputMode="decimal" value={center.lng} onChange={(e) => setCenter((c) => ({ ...c, lng: e.target.value }))} placeholder="e.g. 77.2090" />
            </FieldGroup>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              loading={locating}
              onClick={async () => {
                setLocating(true);
                try {
                  const position = await getCurrentPosition();
                  setCenter({ lat: String(position.latitude), lng: String(position.longitude) });
                } catch (err) {
                  setFieldErrors((f) => ({ ...f, serviceCenter: err.message }));
                } finally {
                  setLocating(false);
                }
              }}
            >
              <Crosshair size={15} aria-hidden="true" /> Use my current location
            </Button>
            {(center.lat || center.lng) && (
              <Button variant="ghost" size="sm" onClick={() => setCenter({ lat: "", lng: "" })}>
                Remove centre
              </Button>
            )}
          </div>
          <FieldGroup label="Service radius (km)" hint="Default 50 km if left empty." error={fieldErrors.serviceRadiusKm}>
            <Input type="number" min={1} max={500} value={radius} onChange={(e) => setRadius(e.target.value)} className="sm:max-w-40" />
          </FieldGroup>
        </Section>

        <Section title="Capacity and response" description="Used when deciding how many cases to offer you and when an offer should expire.">
          <div className="grid gap-4 sm:grid-cols-2">
            <FieldGroup label="Cases at once" error={fieldErrors["capacityConfig.maxConcurrentCases"]}>
              <Input type="number" min={1} max={500} value={maxCases} onChange={(e) => setMaxCases(e.target.value)} />
            </FieldGroup>
            <FieldGroup label="Response commitment (minutes)" error={fieldErrors.responseSlaMinutes}>
              <Input type="number" min={5} max={1440} value={sla} onChange={(e) => setSla(e.target.value)} />
            </FieldGroup>
          </div>
          <label className="flex cursor-pointer items-start gap-3 rounded-md border border-border-strong px-3 py-3">
            <input type="checkbox" checked={autoDispatch} onChange={(e) => setAutoDispatch(e.target.checked)} className="mt-0.5 h-4 w-4 accent-accent-600" />
            <span>
              <span className="block text-sm font-medium">Automatic dispatch</span>
              <span className="block text-xs text-ink-secondary">Allow cases to be routed to you automatically.</span>
            </span>
          </label>
        </Section>

        {/* Appears only while there are unsaved changes. */}
        {dirty && (
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-canvas px-4 py-3 md:left-[72px] lg:left-62">
            <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
              <p className="text-sm text-ink-secondary">You have unsaved changes.</p>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={reset} disabled={update.isPending}>Discard</Button>
                <Button type="submit" variant="accent" loading={update.isPending}>Save changes</Button>
              </div>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
