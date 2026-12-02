import React from "react";

/** Eyebrow (area), the page's single h1, a one-line purpose, and actions on the right. */
export function PageHeader({ eyebrow, title, description, actions, className = "" }) {
  return (
    <header className={`flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between mb-6 sm:mb-8 ${className}`}>
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-1.5">{eyebrow}</div>}
        {/* tabIndex -1 lets route changes move focus here for screen readers. */}
        <h1 tabIndex={-1} data-page-title className="text-2xl sm:text-3xl">
          {title}
        </h1>
        {description && <p className="text-ink-secondary mt-2 max-w-prose">{description}</p>}
      </div>
      {actions && <div className="flex flex-col sm:flex-row gap-2 sm:shrink-0 [&>*]:max-sm:w-full">{actions}</div>}
    </header>
  );
}

export default PageHeader;
