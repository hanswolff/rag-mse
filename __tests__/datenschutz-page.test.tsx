import { render, screen } from "@testing-library/react";
import DatenschutzPage from "../app/datenschutz/page";

describe("DatenschutzPage", () => {
  it("renders the main heading", () => {
    render(<DatenschutzPage />);
    const heading = screen.getByRole("heading", { name: "Datenschutzerklärung" });
    expect(heading).toBeInTheDocument();
    expect(heading.tagName).toBe("H1");
  });

  it("renders the last updated date", () => {
    render(<DatenschutzPage />);
    expect(screen.getByText("Zuletzt geändert: 6. Dezember 2026")).toBeInTheDocument();
  });

  it("renders data protection overview section", () => {
    render(<DatenschutzPage />);
    const heading = screen.getByRole("heading", {
      name: "1. Datenschutz auf einen Blick",
    });
    expect(heading).toBeInTheDocument();
  });

  it("renders cookie information", () => {
    render(<DatenschutzPage />);
    expect(screen.getByText(/Session-Cookies/i)).toBeInTheDocument();
  });

  it("names the e-mail address as rate-limit key for guest registrations, held in memory only", () => {
    render(<DatenschutzPage />);
    const section = screen.getByRole("heading", { name: "3. Hosting und Server-Logs" }).closest("section");
    expect(section).toHaveTextContent(/\(bei Gastanmeldungen\) die angegebene E-Mail-Adresse/);
    expect(section).toHaveTextContent(/nur im Arbeitsspeicher/);
  });

  it("renders hosting section", () => {
    render(<DatenschutzPage />);
    const heading = screen.getByRole("heading", {
      name: "3. Hosting und Server-Logs",
    });
    expect(heading).toBeInTheDocument();
    expect(screen.getByText(/dedimax solutions GmbH/i)).toBeInTheDocument();
    const websiteLink = screen.getByRole("link", { name: "https://dedimax.de" });
    expect(websiteLink).toHaveAttribute("href", "https://dedimax.de");
    expect(websiteLink).toHaveAttribute("target", "_blank");
    expect(websiteLink).toHaveAttribute("rel", "noopener");
    expect(websiteLink.getAttribute("rel")).not.toContain("noreferrer");
    expect(websiteLink).toHaveAttribute("referrerpolicy", "origin-when-cross-origin");
  });

  it("renders contact form section", () => {
    render(<DatenschutzPage />);
    const heading = screen.getByRole("heading", {
      name: "9. Kontaktformular und E-Mail",
    });
    expect(heading).toBeInTheDocument();
    expect(screen.getAllByText(/Einwilligung/i).length).toBeGreaterThan(0);
  });

  it("renders data subject rights section", () => {
    render(<DatenschutzPage />);
    const heading = screen.getByRole("heading", {
      name: "12. Rechte der betroffenen Person",
    });
    expect(heading).toBeInTheDocument();
  });

  it("renders contact for data protection section", () => {
    render(<DatenschutzPage />);
    const heading = screen.getByRole("heading", {
      name: "13. Kontakt für Datenschutz",
    });
    expect(heading).toBeInTheDocument();
    const emailImage = screen.getByAltText("E-Mail-Adresse");
    expect(emailImage).toBeInTheDocument();
    expect(emailImage).toHaveAttribute("src", "/email/datenschutz.svg");
  });

  it("renders back to home link", () => {
    render(<DatenschutzPage />);
    const link = screen.getByRole("link", { name: "Zurück zur Startseite" });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute("href", "/");
  });

  it("renders the main element", () => {
    const { container } = render(<DatenschutzPage />);
    const main = container.querySelector("main");
    expect(main).toBeInTheDocument();
  });

  it("renders all numbered sections", () => {
    render(<DatenschutzPage />);
    expect(screen.getByText(/^1\./)).toBeInTheDocument();
    expect(screen.getByText(/^2\./)).toBeInTheDocument();
    expect(screen.getByText(/^3\./)).toBeInTheDocument();
    expect(screen.getByText(/^4\./)).toBeInTheDocument();
    expect(screen.getByText(/^5\./)).toBeInTheDocument();
    expect(screen.getByText(/^6\./)).toBeInTheDocument();
    expect(screen.getByText(/^7\./)).toBeInTheDocument();
    expect(screen.getByText(/^8\./)).toBeInTheDocument();
    expect(screen.getByText(/^9\./)).toBeInTheDocument();
    expect(screen.getByText(/^10\./)).toBeInTheDocument();
    expect(screen.getByText(/^11\./)).toBeInTheDocument();
    expect(screen.getByText(/^12\./)).toBeInTheDocument();
    expect(screen.getByText(/^13\./)).toBeInTheDocument();
  });

  it("renders the absences section with purpose, recipients and retention", () => {
    render(<DatenschutzPage />);
    const heading = screen.getByRole("heading", { name: "8. Abwesenheiten" });
    const section = heading.closest("section");
    expect(section).toHaveTextContent(/Terminplanung/);
    expect(section).toHaveTextContent(/freiwillig/);
    expect(section).toHaveTextContent(/keine Gesundheits- oder sonstigen sensiblen Angaben/);
    expect(section).toHaveTextContent(/Administratoren und Prüfer/);
    expect(section).toHaveTextContent(/30 Tage nach ihrem Ende automatisch gelöscht/);
    expect(section).toHaveTextContent(/Löschung Ihres Benutzerkontos/);
  });

  it("explains that administrators can enter absences on behalf of users", () => {
    render(<DatenschutzPage />);
    const section = screen.getByRole("heading", { name: "8. Abwesenheiten" }).closest("section");
    expect(section).toHaveTextContent(
      "Auf Ihre Mitteilung hin können Administratoren Abwesenheiten auch für Sie eintragen, ändern oder löschen; der Eintrag zeigt dann, wer ihn eingetragen hat."
    );
    expect(section).toHaveTextContent(/sowie das Benutzerkonto, von dem der Eintrag vorgenommen wurde/);
  });

  it("names the absence retention in the storage duration section", () => {
    render(<DatenschutzPage />);
    const section = screen.getByRole("heading", { name: "11. Speicherdauer" }).closest("section");
    expect(section).toHaveTextContent(/Abwesenheiten werden 30 Tage nach ihrem Ende automatisch gelöscht/);
  });

  it("renders the guest registration section with anchor, legal basis and retention", () => {
    render(<DatenschutzPage />);
    const section = screen.getByRole("heading", { name: "7. Gastanmeldung zu Terminen" }).closest("section");
    expect(section).toHaveAttribute("id", "gastanmeldung");
    expect(section).toHaveTextContent(/Art\. 6 Abs\. 1 lit\. b DSGVO/);
    expect(section).toHaveTextContent(/Double-Opt-in/);
    expect(section).toHaveTextContent(/Administratoren und Prüfer/);
    expect(section).toHaveTextContent(/24 bis 36 Stunden nach dem letzten Absenden/);
    expect(section).toHaveTextContent(/Zurückgezogene Gastanmeldungen werden sofort gelöscht/);
    expect(section).toHaveTextContent(/Abgelehnte und nie entschiedene Gastanmeldungen werden 30 Tage nach dem Termintag vollständig gelöscht/);
    expect(section).toHaveTextContent(/Name, Zustand und Zeitpunkte bleiben als Teilnahmehistorie erhalten, bis der Termin gelöscht wird/);
    expect(section).toHaveTextContent(/E-Mail-Adresse, Telefonnummer, die Token der Links und ein etwaiger früherer Ablehnungsgrund gelöscht/);
    expect(section).toHaveTextContent(/über neue Gastanmeldungen und über das Zurückziehen zugelassener Gastanmeldungen per E-Mail informiert \(mit Ihren Kontaktdaten\)/);
    expect(section).toHaveTextContent(/jederzeit \(außer nach einer Ablehnung\)/);
    expect(section).toHaveTextContent(/Administratoren und Prüfer sehen die Gastanmeldung bereits vorher/);
    expect(section).toHaveTextContent(/in der Datenbank nur gehasht/);
    expect(section).toHaveTextContent(/keine Cookies/);
    expect(section).toHaveTextContent(/die ebenfalls nur Administratoren und Prüfer sehen; eingeloggte Mitglieder sehen lediglich die Anzahl der Teilnehmer/);
    expect(section).not.toHaveTextContent(/sehen eingeloggte Mitglieder Ihren Namen/);
  });

  it("mentions guests entered by administrators in the events section", () => {
    render(<DatenschutzPage />);
    const section = screen.getByRole("heading", { name: "6. Termine und Teilnahmeanmeldungen" }).closest("section");
    expect(section).toHaveTextContent(/Gäste ohne Benutzerkonto nur mit ihrem Namen/);
    expect(section).toHaveTextContent(/sehen nur Administratoren und Prüfer; eingeloggte Mitglieder sehen lediglich die Anzahl der Teilnehmer/);
    expect(section).not.toHaveTextContent(/sehen eingeloggte Mitglieder/);
    expect(section).toHaveTextContent(/Diese Einträge bleiben erhalten, bis der Termin gelöscht wird/);
  });

  it("refers to the guest registration retention in the storage duration section", () => {
    render(<DatenschutzPage />);
    const section = screen.getByRole("heading", { name: "11. Speicherdauer" }).closest("section");
    expect(section).toHaveTextContent(/Für Gastanmeldungen gelten die in Abschnitt 7 genannten Fristen/);
  });
});
