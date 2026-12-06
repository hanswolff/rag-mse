export { metadata } from "./metadata";

import Link from "next/link";
import { DownloadDocumentIcon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";

export default function WaffentechnischeBegriffePage() {
  return (
    <main className="flex-1 bg-gray-50">
      <PageHeader title="Waffentechnische Begriffe" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <section className="card">
          <div className="[&>:first-child]:mt-0 space-y-4 text-base sm:text-lg text-gray-700 leading-relaxed">
            <p>
              Diese Übersicht erläutert wichtige waffentechnische Begriffe in kompakter Form und
              unterstützt beim einheitlichen Verständnis von Aufbau, Funktion und Benennung.
            </p>
            <p>
              Das Dokument eignet sich als Nachschlagewerk für Ausbildung, Einweisung und
              regelmäßige Auffrischung.
            </p>
            <div className="mt-6 text-center">
              <Link
                href="/dokumente/Waffentechnische_Begriffe.pdf"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary document-download-link text-base"
              >
                <DownloadDocumentIcon className="h-5 w-5 shrink-0" />
                <span className="document-download-label">Waffentechnische Begriffe herunterladen (PDF)</span>
              </Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
