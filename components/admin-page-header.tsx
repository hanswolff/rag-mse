import type { ReactNode, Ref } from "react";
import { BackLink } from "@/components/back-link";

interface AdminPageHeaderProps {
  title: string;
  subtitle: ReactNode;
  action?: ReactNode;
  backHref?: string;
  backLabel?: string;
  headingRef?: Ref<HTMLHeadingElement>;
}

export function AdminPageHeader({
  title,
  subtitle,
  action,
  backHref = "/admin/dashboard",
  backLabel = "Zurück zum Dashboard",
  headingRef,
}: AdminPageHeaderProps) {
  return (
    <div className="mb-8">
      <BackLink href={backHref} className="text-base">
        {backLabel}
      </BackLink>
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1
            ref={headingRef}
            tabIndex={headingRef ? -1 : undefined}
            className="text-2xl sm:text-3xl font-bold text-gray-900 focus:outline-none"
          >
            {title}
          </h1>
          <p className="text-base text-gray-600 mt-2">{subtitle}</p>
        </div>
        {action && (
          <div className="shrink-0 [&_button]:touch-manipulation [&_button]:py-2.5 sm:[&_button]:py-2">{action}</div>
        )}
      </div>
    </div>
  );
}
