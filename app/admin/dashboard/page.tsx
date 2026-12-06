"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { Permissions } from "@/lib/permissions";
import { LoadingScreen } from "@/components/loading-screen";
import { appName } from "@/lib/site-config";
import { MenuBadge } from "@/components/nav/menu-badge";
import { usePendingGuestRegistrationsCount } from "@/lib/use-nav-badges";
import {
  BellIcon,
  CalendarIcon,
  ChartBarIcon,
  FileIcon,
  FolderIcon,
  GlobeIcon,
  LocationIcon,
  MailIcon,
  MegaphoneIcon,
  NewsIcon,
  UserAddIcon,
  UsersIcon,
} from "@/components/icons";

const DASHBOARD_CARDS = [
  {
    href: "/admin/benutzerverwaltung",
    icon: UsersIcon,
    title: "Benutzerverwaltung",
    description: "Verwalten Sie Benutzer, senden Sie Einladungen und erstellen Sie neue Konten.",
  },
  {
    href: "/admin/termine",
    icon: CalendarIcon,
    title: "Termine",
    description: "Erstellen, bearbeiten und verwalten Sie Trainingstermine und Wettkämpfe.",
  },
  {
    href: "/admin/gastanmeldungen",
    icon: UserAddIcon,
    title: "Gastanmeldungen",
    description: "Prüfen Sie Gastanmeldungen zu Terminen und lassen Sie Gäste zu oder lehnen Sie sie ab.",
    badge: "pendingGuestRegistrations",
  },
  {
    href: "/admin/fremdtermine",
    icon: GlobeIcon,
    title: "Fremdtermine",
    description: "Pflegen Sie Fremdtermine wie RDL, RK-Veranstaltungen und externe Wettkämpfe.",
  },
  {
    href: "/admin/umfragen",
    icon: ChartBarIcon,
    title: "Umfragen",
    description: "Erstellen und verwalten Sie Umfragen für Mitglieder.",
  },
  {
    href: "/admin/news",
    icon: NewsIcon,
    title: "News",
    description: "Veröffentlichen und verwalten Sie News und Ankündigungen.",
  },
  {
    href: "/admin/standorte",
    icon: LocationIcon,
    title: "Standorte",
    description: "Verwalten Sie Standorte und deren Adressdaten.",
  },
  {
    href: "/admin/ausschreibungen",
    icon: MegaphoneIcon,
    title: "Ausschreibungen",
    description: "Verwalten Sie Ausschreibungen inklusive PDF-Upload, Bearbeiten und Löschen.",
  },
  {
    href: "/admin/dokumente",
    icon: FileIcon,
    title: "Admin-Dokumente",
    description: "Verwalten Sie Admin-Dokumente inklusive Upload, Vorschau, Download und Umbenennung.",
  },
  {
    href: "/admin/mitglied-dokumente",
    icon: FolderIcon,
    title: "Dokumente für Mitglieder",
    description: "Verwalten Sie Dokumente für Mitglieder inklusive Upload, Vorschau, Download und Umbenennung.",
  },
  {
    href: "/admin/benachrichtigungen",
    icon: BellIcon,
    title: "Benachrichtigungen",
    description: "Sehen Sie die versendeten Termin-Erinnerungen und Umfrage-Benachrichtigungen der letzten 30 Tage.",
    requires: "canReadNotificationsAdmin",
  },
  {
    href: "/admin/e-mail-versand",
    icon: MailIcon,
    title: "E-Mail-Versand",
    description: "Überwachen Sie den Postausgang, suchen Sie Metadaten und planen Sie fehlgeschlagene E-Mails neu ein.",
    requires: "canReadOutgoingEmails",
  },
] as const;

export default function AdminDashboardPage() {
  const { data: session, status } = useSession();
  const cardVisibility = {
    canReadNotificationsAdmin: Permissions.canReadNotificationsAdmin(session?.user),
    canReadOutgoingEmails: Permissions.canReadOutgoingEmails(session?.user),
  };

  const pendingGuestRegistrations = usePendingGuestRegistrationsCount(status === "authenticated");

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  if (status === "loading") {
    return <LoadingScreen />;
  }

  const visibleCards = DASHBOARD_CARDS.filter((card) => !("requires" in card) || cardVisibility[card.requires]);

  return (
    <main className="flex-1 bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Adminbereich Dashboard</h1>
          <p className="text-base text-gray-600 mt-2">Willkommen im Administrationsbereich der {appName}.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleCards.map(({ icon: Icon, ...card }) => (
            <Link
              key={card.href}
              href={card.href}
              className="block p-6 bg-white border border-gray-200 rounded-lg hover:shadow-md transition-shadow"
            >
              <div className="flex items-center gap-3 mb-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-blue-50 text-brand-blue-800">
                  <Icon className="h-6 w-6" />
                </span>
                <h2 className="text-lg sm:text-xl font-semibold text-gray-900">{card.title}</h2>
                {"badge" in card && <MenuBadge count={pendingGuestRegistrations} label="offene Gastanmeldungen" />}
              </div>
              <p className="text-sm sm:text-base text-gray-600">
                {card.description}
              </p>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
