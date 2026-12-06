import Link from "next/link";
import type { ReactNode } from "react";

export function TokenPageShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex-1 bg-gray-50">
      <div className="max-w-3xl mx-auto px-4 py-6 sm:py-8 lg:py-10">
        <article className="card">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">{title}</h1>
          {children}
        </article>
      </div>
    </main>
  );
}

export function TokenPageLink({ href = "/termine", children = "Zur Termin-Übersicht" }: { href?: string; children?: ReactNode }) {
  return (
    <Link href={href} className="link-primary">
      {children}
    </Link>
  );
}
