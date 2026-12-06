# Websiteweite Kontrastprüfung

## Auftrag und Umfang

Bestätigt: Kontrastprobleme auf der gesamten Website einschließlich Mitglieder- und Adminbereich beheben, das bestehende Design erhalten; anschließend reviewen, nach main pushen und über deploy.sh bereitstellen.

Prüfumfang: Texte, Buttons, Links, Formulare, Hover, Tastaturfokus und deaktivierte Bedienelemente. Zielwerte: Text 4,5:1, große Schrift 3:1, erkennbare Bedienelemente/Fokus 3:1. Inaktive Bedienelemente sind von den WCAG-Kontrastanforderungen ausgenommen; insbesondere die Pagination soll trotzdem gut lesbar bleiben.

## Bestätigte Ursachen

- Das bisherige Dark-Mode-Mediaquery setzt helle Vordergrundfarbe bei weiterhin weißen Karten, Formularen und Seitenflächen. Die Website erhält in beiden Systemeinstellungen ihr bestehendes helles Erscheinungsbild, einschließlich nativer Formularfelder.
- Aktive „Zurück“-/„Weiter“-Buttons und Links erben ihre Textfarbe. Gemeinsame Pagination-Stile geben Vorder- und Hintergrund explizit vor, einschließlich deaktivierter Zustände.
- Helle Hinweistexte erreichen auf Weiß nur ca. 2,6:1, etwa Passwortanforderungen, deaktivierte Erinnerungsbeschriftungen und Metadaten im Adminbereich. Gemeinsame Klasse `text-muted` verwendet ein dunkleres Grau; helle Footertexte auf dunklem Grund bleiben erhalten.
- Kalendertage außerhalb des aktuellen Monats werden durch FullCalendar auf ca. 1,7:1 abgeblendet. Sie bleiben künftig deckend und unterscheiden sich durch Gewicht und Textfarbe.
- Platzhalter, Pflichtkennzeichen, Statusanzeigen, Formularränder und Tastaturfokus werden gezielt kontrastreicher.
- Bei aktiver Ausschreibung überdeckte der absolut platzierte Hinweis auf der Startseite teilweise die Überschrift. Hinweis und Symbol stehen künftig im normalen Layoutfluss über der Überschrift.

## Validierung

Abgeschlossen: Browsermessung mit axe-core bei heller/dunkler Systemeinstellung, öffentliche Seiten, gültige tokenbasierte Formulare, Mitglieder- und Adminbereich sowie geöffnete Verwaltungsformulare. Tests verwenden ausschließlich eine frische Wegwerfdatenbank. Messberichte werden als Playwright-Artefakte abgelegt; nicht automatisch bewertbare Bild-/Verlaufsflächen werden ergänzend visuell geprüft. Das ist eine Kontrastprüfung, keine vollständige WCAG-Zertifizierung.


## Abschlussprüfung

- Produktionsbuild, Typecheck und Lint erfolgreich.
- Bestehende Browser-Kernsuite: acht Tests erfolgreich (Login, öffentliche Seiten, Termine, Kalender, Teilnahmeanmeldung, Umfragen).
- Vollständige Jest-Suite: 194 Testsuiten, 2.866 Tests erfolgreich.
- `pnpm test:contrast`: zehn Tests erfolgreich; 104 mit axe gemessene Seiten-/Formularzustände bei heller und dunkler Systemeinstellung, keine gemeldeten Textkontrastverstöße.
- Ergänzende numerische Prüfungen: Footertexte und aktive/deaktivierte Pagination mindestens 4,5:1; Fokus, Eingaberänder und Umfrage-Auswahlindikatoren mindestens 3:1; Platzhalter mindestens 4,5:1. Halbtransparente oder bildbasierte Hintergründe werden vom zusätzlichen Messhelfer ausdrücklich abgelehnt statt unzutreffend bewertet.
- Desktop-/Mobilaufnahmen der Seitennavigation und Startseite sowie Bildflächen auf Startseite/Login visuell geprüft; der Ausschreibungshinweis überdeckt die Überschrift bei 1280/390 px nicht mehr.
- axe meldet bei Footer-Pseudoelementen sowie Bild-/Verlaufsflächen teilweise „incomplete“. Footertexte wurden zusätzlich numerisch gegen ihren deckenden Hintergrund geprüft, Bildflächen visuell. PDF-Inhalte selbst sind nicht Gegenstand dieser UI-Kontrastprüfung.
- Standards- und Anforderungsreview abgeschlossen. Die gefundenen schwachen Umfrage-/Erfolgsrahmen und zwei Hinweise zur Robustheit der Testhelfer sind behoben und nachgeprüft; keine offenen Review-Befunde.

Die umfassende Kontrastprüfung ist ein separater manueller Browserlauf; die kleine Kernsuite und die bestehenden Deploy-Gates bleiben erhalten. Messberichte und Aufnahmen werden pro Lauf unter `test-results/` erzeugt. Die geprüften Release-Artefakte dieser Sitzung wurden zusätzlich unter `/tmp/rag-contrast-release-evidence/` gesichert.
