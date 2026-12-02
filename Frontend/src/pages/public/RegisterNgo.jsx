import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { FieldGroup, Input, PasswordInput, Button, InlineAlert, PageHeader } from "../../components/ui";
import { useRegisterNgo } from "../../hooks/api/useAuthApi";
import { useToast } from "../../context/ToastContext";
import { getFieldErrors } from "../../services/api";
import { CATEGORIES } from "../../utils/categories";

const Section = ({ title, children }) => (
  <fieldset className="flex flex-col gap-4 border-t border-border pt-5 first:border-0 first:pt-0">
    <legend className="eyebrow mb-3 float-left w-full">{title}</legend>
    {children}
  </fieldset>
);

export default function RegisterNgo() {
  const [ngoName, setNgoName] = useState("");
  const [ngoEmail, setNgoEmail] = useState("");
  const [ngoPhone, setNgoPhone] = useState("");
  const [ngoAreas, setNgoAreas] = useState("");
  const [ngoCats, setNgoCats] = useState([]);
  const [ngoMax, setNgoMax] = useState(5);
  const [ngoSla, setNgoSla] = useState(60);
  const [admName, setAdmName] = useState("");
  const [admEmail, setAdmEmail] = useState("");
  const [admPass, setAdmPass] = useState("");
  const [admPhone, setAdmPhone] = useState("");
  // Field-level problems returned by the API, keyed by path (e.g. "admin.password").
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");

  const register = useRegisterNgo();
  const toast = useToast();
  const navigate = useNavigate();

  const toggleCat = (value) => setNgoCats((prev) => (prev.includes(value) ? prev.filter((c) => c !== value) : [...prev, value]));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError("");
    if (ngoCats.length === 0) {
      setFieldErrors({ "ngo.supportedCategories": "Choose at least one type of help." });
      return;
    }
    setFieldErrors({});
    try {
      const res = await register.mutateAsync({
        ngo: {
          name: ngoName,
          email: ngoEmail,
          phone: ngoPhone,
          supportedCategories: ngoCats,
          serviceAreas: ngoAreas.split(",").map((a) => a.trim()).filter(Boolean),
          capacityConfig: { maxConcurrentCases: ngoMax, autoDispatchEnabled: true },
          responseSlaMinutes: ngoSla,
        },
        admin: { name: admName, email: admEmail, password: admPass, phone: admPhone },
      });
      if (res.success) {
        toast.success("Registration received", "The platform team will verify your organisation before it can receive cases.");
        navigate("/login");
      }
    } catch (err) {
      const errors = getFieldErrors(err);
      setFieldErrors(errors);
      setFormError(Object.keys(errors).length ? "Please fix the highlighted fields." : err.message);
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
      <PageHeader eyebrow="For relief organisations" title="Register your NGO" description="Tell us what your team can help with. New organisations are verified by the platform team before they receive any reports." />

      <form onSubmit={handleSubmit} className="flex flex-col gap-6 rounded-lg border border-border bg-surface p-5 sm:p-6">
        {formError && <InlineAlert tone="error" title="Registration did not go through">{formError}</InlineAlert>}

        <Section title="Organisation">
          <FieldGroup label="NGO name" error={fieldErrors["ngo.name"]}>
            <Input required value={ngoName} onChange={(e) => setNgoName(e.target.value)} placeholder="e.g. Red Cross Chapter" />
          </FieldGroup>
          <div className="grid gap-4 sm:grid-cols-2">
            <FieldGroup label="NGO email" error={fieldErrors["ngo.email"]}>
              <Input type="email" required value={ngoEmail} onChange={(e) => setNgoEmail(e.target.value)} placeholder="support@ngo.org" />
            </FieldGroup>
            <FieldGroup label="NGO phone" error={fieldErrors["ngo.phone"]}>
              <Input type="tel" required value={ngoPhone} onChange={(e) => setNgoPhone(e.target.value)} placeholder="+91XXXXXXXXXX" />
            </FieldGroup>
          </div>
          <FieldGroup label="Service areas" hint="Separate areas with commas." error={fieldErrors["ngo.serviceAreas"]}>
            <Input required value={ngoAreas} onChange={(e) => setNgoAreas(e.target.value)} placeholder="e.g. Sector 4, Sector 7" />
          </FieldGroup>
        </Section>

        <Section title="What you can help with">
          <FieldGroup label="Types of help" error={fieldErrors["ngo.supportedCategories"]}>
            <div className="grid gap-2 sm:grid-cols-2">
              {CATEGORIES.map((c) => (
                <label key={c.value} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-border-strong px-3 text-sm has-[:checked]:border-accent-600 has-[:checked]:bg-accent-50">
                  <input type="checkbox" checked={ngoCats.includes(c.value)} onChange={() => toggleCat(c.value)} className="h-4 w-4 accent-accent-600" />
                  {c.label}
                </label>
              ))}
            </div>
          </FieldGroup>
          <div className="grid gap-4 sm:grid-cols-2">
            <FieldGroup label="Cases you can handle at once" error={fieldErrors["ngo.capacityConfig.maxConcurrentCases"]}>
              <Input type="number" min={1} max={500} value={ngoMax} onChange={(e) => setNgoMax(+e.target.value)} />
            </FieldGroup>
            <FieldGroup label="Response commitment (minutes)" error={fieldErrors["ngo.responseSlaMinutes"]}>
              <Input type="number" min={5} max={1440} value={ngoSla} onChange={(e) => setNgoSla(+e.target.value)} />
            </FieldGroup>
          </div>
        </Section>

        <Section title="Administrator account">
          <FieldGroup label="Full name" error={fieldErrors["admin.name"]}>
            <Input required value={admName} onChange={(e) => setAdmName(e.target.value)} autoComplete="name" />
          </FieldGroup>
          <FieldGroup label="Email" error={fieldErrors["admin.email"]}>
            <Input type="email" required value={admEmail} onChange={(e) => setAdmEmail(e.target.value)} autoComplete="username" placeholder="admin@ngo.org" />
          </FieldGroup>
          <div className="grid gap-4 sm:grid-cols-2">
            <FieldGroup label="Password" hint="At least 8 characters." error={fieldErrors["admin.password"]}>
              <PasswordInput required minLength={8} autoComplete="new-password" value={admPass} onChange={(e) => setAdmPass(e.target.value)} />
            </FieldGroup>
            <FieldGroup label="Phone" error={fieldErrors["admin.phone"]}>
              <Input type="tel" required value={admPhone} onChange={(e) => setAdmPhone(e.target.value)} placeholder="+91XXXXXXXXXX" />
            </FieldGroup>
          </div>
        </Section>

        <Button type="submit" variant="primary" loading={register.isPending}>
          Create NGO and admin account
        </Button>
      </form>

      <p className="mt-5 text-sm text-ink-secondary">
        Already registered?{" "}
        <Link to="/login" className="font-semibold text-accent-600 underline underline-offset-2">
          Log in
        </Link>
      </p>
    </div>
  );
}
