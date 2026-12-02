import React from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, Search } from "lucide-react";
import { usePublicNgos } from "../../hooks/api/usePublic";
import { StatCard } from "../../components/ui";

const STEPS = [
  {
    title: "Tell us what happened",
    body: "Write it in your own words, in English or Hindi. No account needed. You get a private tracking ID to follow your case.",
  },
  {
    title: "It is checked and sorted",
    body: "Your report is screened, its urgency is assessed and it is matched to the kind of help it needs. Emergencies are never silently dropped.",
  },
  {
    title: "A verified NGO responds",
    body: "Verified NGOs near you are offered the case. When one accepts, volunteers are assigned and you can watch the progress.",
  },
];

export default function Landing() {
  const { data: ngos } = usePublicNgos();

  // Only real numbers are shown; anything unavailable is left out, never faked.
  const verifiedCount = ngos?.length || 0;
  const resolvedCount = ngos?.reduce((sum, n) => sum + (n.resolvedCasesCount || 0), 0) || 0;
  const slaValues = (ngos || []).map((n) => n.responseSlaMinutes).filter((v) => Number.isFinite(v) && v > 0);
  const avgSla = slaValues.length ? Math.round(slaValues.reduce((a, b) => a + b, 0) / slaValues.length) : null;
  const stats = [
    verifiedCount > 0 && { label: "Verified NGOs", value: verifiedCount },
    resolvedCount > 0 && { label: "Cases resolved", value: resolvedCount },
    avgSla && { label: "Average response commitment", value: `${avgSla} min`, hint: "Set by each NGO, not measured" },
  ].filter(Boolean);

  return (
    <div className="flex-1">
      <section className="mx-auto grid w-full max-w-6xl gap-10 px-4 pb-12 pt-10 sm:px-6 md:grid-cols-[1.1fr_0.9fr] md:gap-14 md:pb-20 md:pt-16">
        <div>
          <div className="eyebrow mb-4">Emergency and community relief</div>
          <h1 tabIndex={-1} data-page-title className="text-[2.25rem] leading-[1.08] tracking-[-0.02em] md:text-[3.25rem]">
            Help arrives faster when someone speaks up.
          </h1>
          <p className="mt-5 max-w-prose text-base text-ink-secondary">
            Report an emergency in your own words. We check it, find verified NGOs that can help, and keep you informed until someone is on their way.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              to="/report"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-pill bg-accent-600 px-6 font-semibold text-white hover:bg-accent-700"
            >
              <AlertTriangle size={18} aria-hidden="true" /> Report an emergency
            </Link>
            <Link
              to="/track"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-pill border border-border-strong bg-surface px-6 font-semibold text-ink hover:bg-surface-subtle"
            >
              <Search size={18} aria-hidden="true" /> Track a report
            </Link>
          </div>
          <p className="mt-5 text-sm text-ink-muted">If someone's life is in immediate danger, call your local emergency number first.</p>
        </div>

        <div>
          <h2 className="eyebrow mb-4">How it works</h2>
          <ol className="divide-y divide-border border-y border-border">
            {STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-4 py-5">
                <span className="font-display text-3xl leading-none text-accent-600 tabular w-8 shrink-0" aria-hidden="true">
                  {index + 1}
                </span>
                <div>
                  <h3 className="text-base font-semibold">{step.title}</h3>
                  <p className="mt-1 text-sm text-ink-secondary">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {stats.length > 0 && (
        <section aria-label="Network at a glance" className="border-t border-border bg-surface">
          <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
            <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
              {stats.map((stat) => (
                <StatCard key={stat.label} {...stat} />
              ))}
            </div>
            <Link to="/ngos" className="mt-5 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent-600 hover:underline underline-offset-2">
              Browse the verified NGO network <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
