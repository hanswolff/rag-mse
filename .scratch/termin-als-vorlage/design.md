# Termin als Vorlage

Stand: implementiert und reviewt.

## Bestätigt

- Administratoren verwenden bestehende oder vergangene Termine über „Als Vorlage verwenden“ in der Terminverwaltung.
- Die Aktion öffnet das Formular für einen neuen Termin. Erst Speichern legt diesen an.
- Der neue Termin ist unabhängig vom ursprünglichen Termin; Teilnahmeanmeldungen werden nicht übernommen.
- Das Datum bleibt leer und muss neu gesetzt werden.
- Uhrzeiten, Standort, Titel, Beschreibung, Terminart, Kosten und Plätze werden bearbeitbar übernommen.
- Die Sichtbarkeitsstufe wird übernommen und bleibt vor dem Speichern änderbar.
- Die bisherige Aktion „Daten vom letzten Termin übernehmen“ entfällt zugunsten der gezielten Auswahl am ursprünglichen Termin.
- Verknüpfte Umfragen und deren Stimmen bleiben ausschließlich beim ursprünglichen Termin; sie werden nicht übernommen.
- Zum Auffinden der Vorlage reicht die bestehende paginierte Terminliste; eine zusätzliche Suche ist nicht Teil dieser Änderung.

## Aus bestehendem Verhalten abgeleitet

- Als eigenständiger neuer Termin erhält der Termin eigene Termin-Erinnerungen nach den bestehenden Regeln; Versandhistorie und Erinnerungslinks des Originals werden nicht übernommen.
- Vergangene Termine sind bereits über die nach Datum absteigend sortierte, paginierte Terminverwaltung erreichbar.

## Umsetzung und Abnahme

- „Als Vorlage verwenden“ steht neben den bestehenden Aktionen jedes Termins in `/admin/termine`, auch für vergangene und verborgene Termine.
- Die Aktion ist für Administratoren und Site-Administratoren verfügbar; Prüfer bleiben lesend.
- Das bestehende Erstellungsformular wird mit den oben festgelegten Angaben geöffnet; Standortkoordinaten werden mit übernommen.
- Die Aktion und das Abbrechen speichern nichts. Das Original bleibt unverändert.
- Speichern verwendet die bestehende Terminerstellung einschließlich Validierung, Kollisionshinweisen und Termin-Erinnerungen. Ohne Datum ist Speichern nicht möglich.
- Der handelnde Administrator wird Ersteller des neuen Termins. Identität, Erstellungszeit, Teilnahmeanmeldungen, Umfragen und Versandhistorie des Originals werden nicht übernommen.
- Die bisherige Aktion „Daten vom letzten Termin übernehmen“ wird samt ausschließlich dafür benötigtem Code entfernt.
- Gezielte UI-/Hook-Tests prüfen Vorbelegung einschließlich leerem Datum und übernommener Sichtbarkeitsstufe, Erstellen statt Bearbeiten, Abbrechen und Rollenberechtigungen. Bestehende Tests der bisherigen Übernahme-Aktion werden angepasst.
- Keine neue Entität für Vorlagen und keine Datenbankmigration erforderlich.

## Validierung

- Vollständige Jest-Suite: 194 Testsuiten, 2.866 Tests erfolgreich; darin 83 gezielte Unit-/UI-Tests.
- Lint, Typecheck und Produktionsbuild erfolgreich.
- Zwei Chromium-Browsertests erfolgreich, darunter Vorlage öffnen, Datumspflicht, unabhängigen Termin speichern sowie Desktop-/Mobilansicht ohne horizontalen Überlauf.
- Standards-Review: keine Verstöße oder relevanten Code-Smells; Dokumentationsstatus und TODO abschließend aktualisiert.
- Review gegen diesen Entwurf: keine funktionalen Lücken, Fehlumsetzungen oder fachfremden Erweiterungen.
