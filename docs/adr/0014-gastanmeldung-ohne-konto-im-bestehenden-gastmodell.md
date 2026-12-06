# Gastanmeldung ohne Konto, im bestehenden Gastmodell

Gäste sollen sich selbst zu einem [[Termin]] anmelden können. Wir lösen das als
[[Gastanmeldung]] **ohne Benutzerkonto**: Der Gast bestätigt seine E-Mail-Adresse per
Link, ein Administrator lässt ihn zu oder lehnt mit [[Ablehnungsgrund]] ab. Gespeichert
wird sie im bestehenden Modell `GuestRegistration`, das um Kontaktdaten, Herkunft
(Administrator/Selbst) und Zustand erweitert wird. Vom Administrator erfasste Gäste
bleiben dort ohne Prüfung gültig.

Damit gibt es erstmals ein öffentliches Formular, das personenbezogene Daten annimmt,
obwohl der Grundsatz „keine öffentliche Registrierung“ weiter gilt: Er betrifft
[[Benutzer]]konten, und die entstehen weiterhin nur per [[Einladung]].

## Considered Options

- **Gewählt: Gastanmeldung als erweiterte `GuestRegistration`.** Ein Gast erscheint in
  Teilnehmerliste und [[Belegung]] genau einmal, egal wie er erfasst wurde, und der Code
  für die Belegung bleibt eine Quelle.
- **Verworfen: Gast-Konto mit eigener Rolle.** Login, Passwort und Rechteprüfung für
  Personen, die nur einmal teilnehmen wollen. Das wäre unverhältnismäßig und würde die
  Einladungsregel aufweichen.
- **Verworfen: eigenes Modell für Selbstanmeldungen, das bei Zulassung in
  `GuestRegistration` kopiert wird.** Zwei Quellen für dieselbe Person und Kopierlogik,
  die bei Widerruf und Rückzug synchron gehalten werden müsste.

## Consequences

- Nur *Öffentlich*-Termine, bei denen ein Administrator Gastanmeldungen geöffnet hat,
  nehmen Gastanmeldungen an, und das bis Terminbeginn.
- Das Formular antwortet immer neutral, damit sich nicht ausforschen lässt, wer sich zu
  welchem Termin angemeldet hat. Alles Weitere erfährt nur der Inhaber der E-Mail-Adresse.
- Kontaktdaten werden 30 Tage nach dem Termin entfernt, und abgelehnte Gastanmeldungen
  werden dann ganz gelöscht.
