import type { ReactNode } from "react";

export default function SectionHeading({
  logoSrc,
  eyebrow,
  title,
  subtitle,
  className = "",
  align = "center",
  action,
}: {
  logoSrc?: string;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  className?: string;
  align?: "center" | "left";
  action?: ReactNode;
}) {
  if (align === "left") {
    return (
      <div className={`flex flex-wrap items-end justify-between gap-3 ${className}`}>
        <div>
          <h2 className="font-display text-2xl font-extrabold text-brand-charcoal sm:text-3xl">
            {title}
          </h2>
          {subtitle && <p className="mt-1.5 text-sm text-muted sm:text-base">{subtitle}</p>}
        </div>
        {action}
      </div>
    );
  }

  return (
    <div className={`mx-auto max-w-2xl text-center ${className}`}>
      {logoSrc ? (
        <img src={logoSrc} alt="" className="mx-auto h-16 w-auto max-md:h-14" />
      ) : (
        eyebrow && (
          <span className="inline-block -rotate-2 rounded-full border-2 border-brand-charcoal bg-brand-pink px-4 py-1 font-display text-sm font-bold text-white shadow-comic-sm">
            {eyebrow}
          </span>
        )
      )}
      <h2 className="mt-4 font-display text-3xl font-extrabold text-brand-charcoal max-md:text-2xl sm:text-4xl">
        {title}
      </h2>
      {subtitle && (
        <p className="mt-3 text-base text-muted max-md:text-sm">{subtitle}</p>
      )}
    </div>
  );
}
