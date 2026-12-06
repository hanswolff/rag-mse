export { metadata } from "./metadata";

import { BackLink } from "@/components/back-link";
import { PostalAddress } from "@/components/postal-address";
import { appName } from "@/lib/site-config";

export default function DatenschutzPage() {
  return (
    <main className="flex-1 bg-gray-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <div className="card">
          <h1 className="text-2xl sm:text-3xl font-bold text-center mb-6 sm:mb-8 text-gray-900">Datenschutzerklärung</h1>
          <p className="text-center text-sm text-gray-600 -mt-3 mb-6 sm:mb-8">Zuletzt geändert: 6. Dezember 2026</p>

          <section className="mb-6 sm:mb-8">
            <h2 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4 text-gray-900">1. Datenschutz auf einen Blick</h2>
            <p className="mb-4 text-base sm:text-base text-gray-800">
              Die folgenden Hinweise geben einen einfachen Überblick darüber, was mit Ihren personenbezogenen Daten
              passiert, wenn Sie unsere Website besuchen oder Funktionen im Mitgliederbereich nutzen.
            </p>
            <p className="text-base sm:text-base text-gray-800">
              Personenbezogene Daten sind alle Daten, mit denen Sie persönlich identifiziert werden können. Ausführliche
              Informationen zum Thema Datenschutz finden Sie in den folgenden Abschnitten dieser Erklärung.
            </p>
          </section>

          <section className="mb-6 sm:mb-8">
            <h2 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4 text-gray-900">2. Verantwortlicher</h2>
            <p className="text-base sm:text-base text-gray-800">
              Verantwortlich für die Datenverarbeitung ist die {appName}. Die Kontaktdaten finden Sie im
              Abschnitt &bdquo;Kontakt für Datenschutz&ldquo; am Ende dieser Seite.
            </p>
          </section>

          <section className="mb-6 sm:mb-8">
            <h2 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4 text-gray-900">3. Hosting und Server-Logs</h2>
            <p className="text-base sm:text-base text-gray-800">
              Wir hosten die Inhalte unserer Website bei folgendem Anbieter:
            </p>
            <address
              className="mt-2 not-italic text-base text-gray-800 leading-snug space-y-1"
              itemScope
              itemType="https://schema.org/Organization"
            >
              <p><strong className="text-gray-900">Anbieter:</strong> <span itemProp="name">dedimax solutions GmbH</span></p>
              <PostalAddress label="Adresse:" street="Wieseneck 32" postalCode="17192" locality="Waren (Müritz)" />
            </address>
            <p className="text-base sm:text-base text-gray-800">
              <strong>Website:</strong>{" "}
              <a
                href="https://dedimax.de"
                itemProp="url"
                target="_blank"
                rel="noopener"
                referrerPolicy="origin-when-cross-origin"
                className="underline hover:no-underline"
              >
                https://dedimax.de
              </a>
            </p>
            <p className="mt-4 text-base sm:text-base text-gray-800">
              Beim Aufruf der Website verarbeiten wir Server-Logdaten (z. B. IP-Adresse, Zeitpunkt, aufgerufene Seite,
              User-Agent). Diese Daten werden zur Gewährleistung der Sicherheit und zur Fehleranalyse verarbeitet.
              Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse).
            </p>
            <p className="mt-4 text-base sm:text-base text-gray-800">
              Zusätzlich setzen wir technische Missbrauchsschutz-Mechanismen (Rate-Limiting) ein, z. B. für Login,
              Token-Links, Kontaktanfragen und Gastanmeldungen. Dafür verarbeiten wir je nach Endpunkt insbesondere
              IP-Adresse bzw. Client-Identifier oder (bei Gastanmeldungen) die angegebene E-Mail-Adresse sowie
              Zeitstempel und Zählwerte. Diese Zähler halten wir nur im Arbeitsspeicher des Servers und nur für die
              Dauer des jeweiligen Zeitfensters.
            </p>
          </section>

          <section className="mb-6 sm:mb-8">
            <h2 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4 text-gray-900">4. Mitgliederbereich, Login und Cookies</h2>
            <p className="mb-4 text-base sm:text-base text-gray-800">
              Für den Mitgliederbereich verarbeiten wir Ihre Zugangsdaten (E-Mail-Adresse und Passwort). Das Passwort
              wird ausschließlich verschlüsselt (gehasht) gespeichert. Zusätzlich verarbeiten wir Mitgliedsdaten wie
              Name, Adresse, Telefon, Rolle sowie Erstellungs- und Änderungszeitpunkte.
            </p>
            <p className="mb-4 text-base sm:text-base text-gray-800">
              Für den Login setzen wir notwendige Session-Cookies, die für die Nutzung des Mitgliederbereichs
              erforderlich sind. Rechtsgrundlage hierfür ist § 25 Abs. 2 Nr. 2 TDDDG (technisch erforderlich) sowie
              Art. 6 Abs. 1 lit. b und lit. f DSGVO. Die Einwilligung in den Cookie-Hinweis und die Filterauswahl im
              Kalender werden in Ihrem Browser lokal in <strong>localStorage</strong> gespeichert.
            </p>
            <p className="text-base sm:text-base text-gray-800">
              Rechtsgrundlage für die Verarbeitung im Mitgliederbereich ist Art. 6 Abs. 1 lit. b DSGVO
              (Vertrag/Mitgliedschaft) sowie Art. 6 Abs. 1 lit. f DSGVO (Sicherheit, Betrieb).
            </p>
          </section>

          <section className="mb-6 sm:mb-8">
            <h2 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4 text-gray-900">5. Einladungen und Passwort-Reset</h2>
            <p className="mb-4 text-base sm:text-base text-gray-800">
              Admins können Einladungen per E-Mail versenden. Dabei verarbeiten wir die E-Mail-Adresse der eingeladenen
              Person sowie einen Einladungs-Token.
            </p>
            <p className="text-base sm:text-base text-gray-800">
              Bei der &bdquo;Passwort vergessen&ldquo;-Funktion verarbeiten wir Ihre E-Mail-Adresse und speichern einen
              Reset-Token ausschließlich gehasht. Der Token ist zeitlich befristet (24 Stunden). Rechtsgrundlage ist
              Art. 6 Abs. 1 lit. b DSGVO.
            </p>
          </section>

          <section className="mb-6 sm:mb-8">
            <h2 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4 text-gray-900">6. Termine und Teilnahmeanmeldungen</h2>
            <p className="mb-4 text-base sm:text-base text-gray-800">
              Wir verarbeiten Terminangaben (Datum, Uhrzeit, Ort, Beschreibung). Mitglieder können ihre Teilnahme
              (Ja/Nein/Vielleicht) pro Termin anmelden. Pro Mitglied ist eine Anmeldung möglich.
            </p>
            <p className="text-base sm:text-base text-gray-800">
              Administratoren und Prüfer können die Anmeldungen mit Namen einsehen, um die Organisation zu ermöglichen;
              andere Mitglieder sehen nur die Anzahl der Anmeldungen und ihre eigene Anmeldung. Rechtsgrundlage ist
              Art. 6 Abs. 1 lit. b DSGVO (Mitgliedschaft/Organisation).
            </p>
            <p className="mt-4 text-base sm:text-base text-gray-800">
              Sofern in Ihren Benachrichtigungseinstellungen aktiviert, senden wir zusätzlich Termin-Erinnerungen per
              E-Mail. Diese enthalten personalisierte, zeitlich befristete Token-Links zur direkten Anmeldung
              (Ja/Nein/Vielleicht) sowie zur Deaktivierung zukünftiger Erinnerungen. Die Token werden serverseitig nur
              in gehashter Form gespeichert.
            </p>
            <p className="mt-4 text-base sm:text-base text-gray-800">
              Administratoren können außerdem Gäste ohne Benutzerkonto nur mit ihrem Namen zu einem Termin eintragen.
              Die Namen (mit dem Zusatz &bdquo;(Gast)&ldquo;) sehen nur Administratoren und Prüfer; eingeloggte Mitglieder
              sehen lediglich die Anzahl der Teilnehmer. Diese Einträge bleiben erhalten, bis der Termin gelöscht wird.
            </p>
          </section>

          <section id="gastanmeldung" className="mb-6 sm:mb-8 scroll-mt-20 sm:scroll-mt-28">
            <h2 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4 text-gray-900">7. Gastanmeldung zu Terminen</h2>
            <p className="mb-4 text-base sm:text-base text-gray-800">
              Bei ausgewählten öffentlichen Terminen können Sie sich ohne Benutzerkonto als Gast anmelden. Zweck ist Ihre
              Teilnahme an diesem einen Termin: Administratoren des Vereins prüfen jede Gastanmeldung und lassen sie zu
              oder lehnen sie ab.
            </p>
            <p className="mb-4 text-base sm:text-base text-gray-800">
              Dabei verarbeiten wir Ihren Namen, Ihre E-Mail-Adresse, optional Ihre Telefonnummer, den Termin, die
              Zeitpunkte von Anmeldung, Bestätigung und Entscheidung, den Zustand Ihrer Gastanmeldung (unbestätigt,
              offen, zugelassen oder abgelehnt), den Administrator, der entschieden hat, sowie im Fall einer Ablehnung
              den Ablehnungsgrund, den wir Ihnen per E-Mail mitteilen. Die zeitlich befristeten Token für die Links in
              unseren E-Mails speichern wir in der Datenbank nur gehasht; im Klartext liegen sie nur im Versandpuffer,
              bis die E-Mail versendet ist, bei einem fehlgeschlagenen Versand höchstens 30 Tage.
            </p>
            <p className="mb-4 text-base sm:text-base text-gray-800">
              Nach dem Absenden des Formulars erhalten Sie eine E-Mail mit einem Bestätigungslink (Double-Opt-in).
              Administratoren und Prüfer sehen die Gastanmeldung bereits vorher; entscheiden können die Administratoren
              aber erst, wenn Sie Ihre E-Mail-Adresse darüber bestätigt haben. Über die Entscheidung informieren wir Sie
              per E-Mail. Bis zum Beginn des Termins können Sie Ihre Gastanmeldung jederzeit (außer nach einer
              Ablehnung) über den Link in unseren E-Mails zurückziehen; sie wird dann sofort gelöscht.
            </p>
            <p className="mb-4 text-base sm:text-base text-gray-800">
              Ihre Kontaktdaten und den Zustand Ihrer Gastanmeldung sehen nur die Administratoren und Prüfer des
              Vereins. Die Administratoren werden zudem über neue Gastanmeldungen und über das Zurückziehen zugelassener
              Gastanmeldungen per E-Mail informiert (mit Ihren Kontaktdaten). Ist Ihre Gastanmeldung zugelassen, erscheint Ihr Name
              mit dem Zusatz &bdquo;(Gast)&ldquo; in der Teilnehmerliste, die ebenfalls nur Administratoren und Prüfer
              sehen; eingeloggte Mitglieder sehen lediglich die Anzahl der Teilnehmer. Alle E-Mails versenden wir wie unsere übrigen E-Mails über unsere selbst gehostete
              E-Mail-Infrastruktur. Eine Weitergabe an Dritte findet nicht statt. Das Formular setzt keine Cookies und
              verwendet kein Tracking; zum Schutz vor Missbrauch nutzen wir ein für Menschen unsichtbares Feld, eine
              Messung der Ausfüllzeit im Browser und das in Abschnitt 3 beschriebene Rate-Limiting.
            </p>
            <p className="mb-2 text-base sm:text-base text-gray-800">Wir löschen Ihre Daten wie folgt:</p>
            <ul className="mb-4 list-disc pl-6 space-y-1 text-base sm:text-base text-gray-800">
              <li>
                Nicht bestätigte Gastanmeldungen werden 24 bis 36 Stunden nach dem letzten Absenden des Formulars
                vollständig gelöscht.
              </li>
              <li>Zurückgezogene Gastanmeldungen werden sofort gelöscht.</li>
              <li>
                Abgelehnte und nie entschiedene Gastanmeldungen werden 30 Tage nach dem Termintag vollständig gelöscht.
              </li>
              <li>
                Bei zugelassenen Gastanmeldungen werden 30 Tage nach dem Termintag E-Mail-Adresse, Telefonnummer, die
                Token der Links und ein etwaiger früherer Ablehnungsgrund gelöscht. Name, Zustand und Zeitpunkte bleiben
                als Teilnahmehistorie erhalten, bis der Termin gelöscht wird.
              </li>
              <li>
                Wird der Termin gelöscht, werden alle Gastanmeldungen dazu sofort gelöscht. Offene und zugelassene Gäste
                erhalten in diesem Fall gegebenenfalls vorher eine Absage per E-Mail.
              </li>
              <li>
                In unserem Versandprotokoll werden Empfänger und Inhalt der E-Mails zur Gastanmeldung 30 Tage nach dem
                Versand entfernt. In Server-Logs erscheint Ihre E-Mail-Adresse nur maskiert.
              </li>
            </ul>
            <p className="text-base sm:text-base text-gray-800">
              Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (Durchführung Ihrer Teilnahme am Termin).
            </p>
          </section>

          <section className="mb-6 sm:mb-8">
            <h2 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4 text-gray-900">8. Abwesenheiten</h2>
            <p className="mb-4 text-base sm:text-base text-gray-800">
              Eingeloggte Benutzer können freiwillig Abwesenheiten eintragen, also Zeiträume, in denen sie nicht
              verfügbar sind. Zweck ist die Terminplanung des Vereins: Administratoren sehen, ob ein geplanter Termin
              mit Abwesenheiten zusammenfällt.
            </p>
            <p className="mb-4 text-base sm:text-base text-gray-800">
              Dabei verarbeiten wir den Zeitraum (Start- und Enddatum, ganztägig oder mit Uhrzeit), einen optionalen
              kurzen Grund, die Zuordnung zu Ihrem Benutzerkonto sowie das Benutzerkonto, von dem der Eintrag
              vorgenommen wurde. Die Angabe ist freiwillig; ohne sie entstehen Ihnen keine Nachteile. Bitte machen Sie
              im Grund keine Gesundheits- oder sonstigen sensiblen Angaben – &bdquo;Urlaub&ldquo; oder
              &bdquo;verhindert&ldquo; genügt.
            </p>
            <p className="mb-4 text-base sm:text-base text-gray-800">
              Ihre Abwesenheiten sehen nur Sie selbst sowie die Administratoren und Prüfer des Vereins (mit Ihrem Namen,
              dem Zeitraum und dem Grund). Andere Mitglieder und Besucher der Website sehen sie nicht.
            </p>
            <p className="text-base sm:text-base text-gray-800">
              Abwesenheiten werden 30 Tage nach ihrem Ende automatisch gelöscht, bei Löschung Ihres Benutzerkontos
              sofort. Sie können eigene Abwesenheiten jederzeit selbst ändern oder löschen. Auf Ihre Mitteilung hin
              können Administratoren Abwesenheiten auch für Sie eintragen, ändern oder löschen; der Eintrag zeigt dann,
              wer ihn eingetragen hat. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (Mitgliedschaft/Organisation).
            </p>
          </section>

          <section className="mb-6 sm:mb-8">
            <h2 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4 text-gray-900">9. Kontaktformular und E-Mail</h2>
            <p className="mb-4 text-base sm:text-base text-gray-800">
              Wenn Sie uns per Kontaktformular Anfragen senden, verarbeiten wir Ihren Namen, Ihre E-Mail-Adresse und
              Ihre Nachricht zur Bearbeitung. Rechtsgrundlage ist Art. 6 Abs. 1 lit. a DSGVO (Einwilligung).
            </p>
            <p className="text-base sm:text-base text-gray-800">
              Die E-Mail-Zustellung erfolgt über unsere selbst gehostete E-Mail-Infrastruktur. Eine Weitergabe an
              externe E-Mail-Dienstleister findet nicht statt.
            </p>
          </section>

          <section className="mb-6 sm:mb-8">
            <h2 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4 text-gray-900">10. Karten und Geocoding</h2>
            <p className="mb-4 text-base sm:text-base text-gray-800">
              Auf der Termin-Detailseite binden wir Karten von OpenStreetMap ein. Dabei werden Inhalte von
              OpenStreetMap-Servern geladen. Es werden technisch notwendige Daten (z. B. IP-Adresse) an OpenStreetMap
              übertragen.
            </p>
            <p className="mb-4 text-base sm:text-base text-gray-800">
              Im Adminbereich können Adressen über den Dienst Nominatim (OpenStreetMap) geokodiert werden. Dabei wird
              die eingegebene Adresse an Nominatim übertragen.
            </p>
            <p className="text-base sm:text-base text-gray-800">
              Die Kartenbibliothek Leaflet und Marker-Grafiken werden lokal von unserem Server geladen. Rechtsgrundlage
              ist Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an einer nutzerfreundlichen Darstellung von
              Terminen).
            </p>
          </section>

          <section className="mb-6 sm:mb-8">
            <h2 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4 text-gray-900">11. Speicherdauer</h2>
            <p className="mb-4 text-base sm:text-base text-gray-800">
              Wir speichern personenbezogene Daten nur so lange, wie es für die jeweiligen Zwecke erforderlich ist.
              Mitgliedsdaten werden in der Regel bis zum Ende der Mitgliedschaft gespeichert. Kontaktanfragen werden nach
              Abschluss der Bearbeitung gelöscht, sofern keine gesetzlichen Aufbewahrungspflichten bestehen.
              Abwesenheiten werden 30 Tage nach ihrem Ende automatisch gelöscht, spätestens jedoch mit dem
              Benutzerkonto.
              Für Gastanmeldungen gelten die in Abschnitt 7 genannten Fristen.
            </p>
            <p className="text-base sm:text-base text-gray-800">
              Server-Logdaten werden für Sicherheits- und Fehleranalysezwecke vorübergehend gespeichert und anschließend
              gelöscht oder anonymisiert.
            </p>
          </section>

          <section className="mb-6 sm:mb-8">
            <h2 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4 text-gray-900">
              12. Rechte der betroffenen Person
            </h2>
            <p className="mb-2 text-base sm:text-base text-gray-800">
              Sie haben jederzeit das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung,
              Datenübertragbarkeit sowie Widerspruch gegen die Verarbeitung. Zudem steht Ihnen ein Beschwerderecht bei
              einer Aufsichtsbehörde zu.
            </p>
          </section>

          <section>
            <h2 className="text-lg sm:text-xl font-semibold mb-3 sm:mb-4 text-gray-900">13. Kontakt für Datenschutz</h2>
            <p className="mb-2 text-base sm:text-base text-gray-800">
              Bei Fragen zum Datenschutz können Sie sich jederzeit an uns wenden:
            </p>
            <div className="mb-2">
              {/* Using <img> for tiny SVG email obfuscation (389 bytes) - next/image optimizations not applicable */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/email/datenschutz.svg"
                alt="E-Mail-Adresse"
                className="inline-block align-middle"
              />
            </div>
            <address
              className="not-italic text-base text-gray-800 leading-snug space-y-1"
              itemScope
              itemType="https://schema.org/Person"
            >
              <p><strong className="text-gray-900">Postanschrift:</strong></p>
              <p className="font-medium text-gray-900" itemProp="name">Hans Wolff</p>
              <PostalAddress street="Wieseneck 32" postalCode="17192" locality="Waren (Müritz)" />
            </address>
          </section>
        </div>

        <div className="mt-4 text-center text-base text-gray-800">
          <BackLink href="/" className="font-medium">
            Zurück zur Startseite
          </BackLink>
        </div>
      </div>
    </main>
  );
}
