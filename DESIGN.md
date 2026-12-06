---
name: RAG Schießsport MSE
description: Vereinswebsite einer Reservistenarbeitsgemeinschaft – Termine, Kalender, Mitglieder- und Adminbereich.
colors:
  signal-red: "#c8102e"
  signal-red-deep: "#a10d25"
  signal-red-focus: "#d23b4e"
  night-navy: "#13202d"
  slate-navy: "#1e2f41"
  navy-mist: "#c6d1db"
  navy-haze: "#f2f5f7"
  navy-pale: "#e1e7ec"
  illustration-steel: "#7f94ac"
  reservist-gold: "#c9a54b"
  page-gray: "#f6f7f9"
  surface-gray: "oklch(98.5% 0.002 247.839)"
  surface-white: "#ffffff"
  ink: "#1b1f23"
  heading-ink: "oklch(21% 0.034 264.665)"
  body-gray: "oklch(44.6% 0.03 256.802)"
  quiet-gray: "oklch(55.1% 0.027 264.364)"
  hairline-gray: "oklch(92.8% 0.006 264.531)"
  danger-red: "oklch(57.7% 0.245 27.325)"
  danger-red-deep: "oklch(50.5% 0.213 27.518)"
  danger-border: "oklch(80.8% 0.114 19.571)"
typography:
  display:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1.11
  headline:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: 1.2
  title:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 500
    lineHeight: 1.5
  nav:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.5
    letterSpacing: "0.025em"
rounded:
  sm: "0.25rem"
  md: "0.375rem"
  lg: "0.5rem"
  xl: "0.75rem"
  full: "9999px"
spacing:
  button-y: "8px"
  button-x: "16px"
  compact-x: "12px"
  card-compact: "16px"
  card: "24px"
  card-wide: "32px"
  empty-state-y: "48px"
components:
  button-primary:
    backgroundColor: "{colors.signal-red}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
  button-primary-hover:
    backgroundColor: "{colors.signal-red-deep}"
  button-secondary:
    backgroundColor: "{colors.slate-navy}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
  button-secondary-hover:
    backgroundColor: "{colors.night-navy}"
  button-outline:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.night-navy}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
  button-outline-hover:
    backgroundColor: "{colors.navy-haze}"
  button-danger-outline:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.danger-red-deep}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
  button-danger:
    backgroundColor: "{colors.danger-red}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
  button-danger-hover:
    backgroundColor: "{colors.danger-red-deep}"
  button-compact:
    padding: "10px 12px"
    height: "44px"
  button-icon:
    backgroundColor: "{colors.surface-white}"
    rounded: "{rounded.md}"
    size: "32px"
  input:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.heading-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "10px 12px"
  card:
    backgroundColor: "{colors.surface-white}"
    rounded: "{rounded.lg}"
    padding: "{spacing.card}"
  card-compact:
    backgroundColor: "{colors.surface-white}"
    rounded: "{rounded.lg}"
    padding: "{spacing.card-compact}"
  badge:
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "2px 8px"
  page-header:
    backgroundColor: "{colors.night-navy}"
    textColor: "{colors.surface-white}"
    typography: "{typography.display}"
  nav-link-active:
    textColor: "{colors.signal-red-deep}"
    typography: "{typography.nav}"
---

# Design System: RAG Schießsport MSE

## Overview

**Creative North Star: "Das Vereinsheim in Uniformfarben"**

Ein nüchternes, verlässliches Vereinsportal in den Farben der Reservisten: Nachtblau als tragende Fläche, Signalrot als einzige Handlungsfarbe, Gold als sparsamer Ehrenakzent. Öffentliche Seiten zeigen Rahmen und Wappen (dunkle Banner mit Foto- und Musterschicht, rote 4-px-Linien, Wellenkanten zum Footer); Mitglieder- und Adminbereich werden bewusst schlicht – helle Fläche, weiße Karten, klare Überschriften, Textknöpfe.

Die Dichte ist mittel und auf Lesbarkeit für alle Altersgruppen ausgelegt: Fließtext und Bedienelemente stehen durchgängig bei 16 px, Touch-Ziele erreichen mobil 44 px. Die Sprache ist Deutsch, und die Typografie im Text folgt deutschen Regeln.

**Key Characteristics:**
- Nachtblau + Signalrot + Gold; alles Übrige ist neutrales Grau.
- Weiße Karten mit weichem Schatten auf hellgrauer Fläche.
- 16 px als Mindestgröße für Text in Formularen, Tabellen und Knöpfen.
- Öffentlich: Banner und Wellen. Intern: schlichte Überschrift mit Zurück-Link.
- Textknöpfe statt Symbolknöpfe, außer in dichten Tabellen.

## Colors

Zwei Markenfarben mit klarer Rollenteilung, ein Goldakzent und eine kühle Grauskala; Rot für Gefahr ist eine eigene, von der Marke getrennte Familie.

### Primary
- **Signalrot** (signal-red): Primärknöpfe, aktive Navigation (Unterstrich), 4-px-Trennlinie unter der Navigation und über dem Footer, Checkbox-Akzent. Hover und Textlinks in **Signalrot tief** (signal-red-deep).
- **Fokusrot** (signal-red-focus): globaler Fokusrahmen und Kalender-„Jetzt“-Linie.

### Secondary
- **Nachtblau** (night-navy): Footer, Seitenkopf-Banner, Navigationstext, Text auf Outline-Knöpfen. **Schiefernavy** (slate-navy) für Sekundärknöpfe und eigene Termine im Kalender.
- **Navy-Nebel / -Dunst** (navy-mist, navy-haze, navy-pale): Rahmen der Outline-Knöpfe, Hover-Fläche, Untertitel im Banner. **Stahlblau** (illustration-steel) färbt die Leerzustands-Illustrationen.

### Tertiary
- **Reservistengold** (reservist-gold): Footer-Überschriften, Link-Hover im Footer, heutiger Tag im Kalender, Fremdtermine (Goldfamilie). Nie als Knopf- oder Flächenfarbe.

### Neutral
- **Seitengrau** (page-gray) als Body-Hintergrund; **Flächengrau** (surface-gray) als Hintergrund von Admin-, Mitglieder- und Token-Seiten sowie Tabellenköpfen.
- **Tinte** (ink, heading-ink) für Text und Überschriften; **Textgrau** (body-gray) für Untertitel; **Leisegrau** (quiet-gray) für Eingaberahmen, Leerzustandstext und Hilfetexte; **Haarlinie** (hairline-gray) für Tabellenrahmen und Trenner.
- **Gefahrrot** (danger-red, danger-red-deep, danger-border): ausschließlich destruktive Aktionen und Fehlermeldungen.

### Named Rules
**The Eine-Handlungsfarbe Rule.** Signalrot markiert, was man tun soll (Primärknopf, aktiver Navipunkt). Destruktives verwendet das getrennte Gefahrrot, nie Markenrot.

**The Gold-ist-Auszeichnung Rule.** Gold erscheint nur als Schrift-, Linien- oder Tönungsakzent auf Nachtblau oder im Kalender, nie als Fläche eines Bedienelements.

## Typography

**Display Font:** System-Sans (ui-sans-serif, system-ui)
**Body Font:** System-Sans (ui-sans-serif, system-ui)

**Character:** Eine einzige Familie, Hierarchie nur über Größe und Gewicht (700 für Seitentitel, 600 für Abschnitte und Knöpfe).

### Hierarchy
- **Display** (700, 1.5rem → 2.25rem ab md): Titel im öffentlichen Seitenkopf-Banner, weiß auf Nachtblau.
- **Headline** (700, 1.5rem → 1.875rem ab sm): h1 auf Admin- und Mitgliederseiten; Token-Seiten 1.5rem.
- **Title** (600, 1.125rem → 1.25rem): Karten- und Listenüberschriften, Modal-Titel.
- **Body** (400, 1rem, 1.5): Fließtext, Tabellenzellen, Untertitel (Textgrau, mt-2, mit Schlusspunkt).
- **Label** (500, 1rem): Formular-Labels, Badges. Hilfetexte 1rem in Leisegrau.
- **Nav** (600, 1rem, Versalien, 0.025em): Hauptnavigation desktop und mobil.

### Named Rules
**The 16-px-Boden Rule.** Bedienbarer und lesbarer Inhalt (Eingaben, Labels, Tabellen, Knöpfe, Badges) steht bei 1rem. Kleiner nur für Nebeninformationen (Footer-Metadaten, Kalender-Tags, Upload-Untertitel).

**The Deutsche-Satzzeichen Rule.** „–“ (Halbgeviertstrich) für Zeitspannen und leere Werte, „…“ als ein Zeichen ohne vorangestelltes Leerzeichen, deutsche Anführungszeichen „…“.

## Layout

Zentrierte Spalte mit `max-w-7xl` (80rem) für Navigation, Footer, Seitenkopf und alle Admin-Seiten; Token-Seiten schmal mit `max-w-3xl`. Seitenränder 16 px, ab sm 24 px, ab lg 32 px; vertikal 24 px, ab sm 32 px. Abstände zwischen Kopf und Inhalt 32 px (mb-8).

Breakpoints: sm 640, md 768, lg 1024, xl 1280, 2xl 1536 px. Die Desktop-Navigation erscheint erst ab xl; darunter Burger-Menü (44×44 px Auslöser). Admin-Listen zeigen unter md eine Kartenliste, ab md eine Tabelle in gerahmtem Scroll-Container. Navigation ist sticky, 56 px hoch, ab sm 80 px.

## Elevation & Depth

Hybrid: helle Fläche, weiße Karten mit weichen, neutralen Tailwind-Schatten; Tiefe auf öffentlichen Seiten zusätzlich durch dunkle Bannerflächen mit Foto (16–38 % Deckkraft) und Rautenmuster. Keine farbigen oder harten Schatten.

### Shadow Vocabulary
- **Karte** (Tailwind shadow-md): Standardkarte.
- **Kompaktkarte / Navigation / Kalender** (Tailwind shadow / shadow-sm): Listen-Container, sticky Navigation, Kalenderrahmen.
- **Feature / Modal** (Tailwind shadow-lg → shadow-xl): hervorgehobene Karten (heben sich bei Hover um 4 px) und Dialoge.

### Named Rules
**The Weicher-Schatten Rule.** Schatten sind diffus, neutral schwarz bei 10 % Deckkraft. Bewegung nur bei Hover auf Geräten mit Maus (`@media (hover: hover)`).

## Shapes

Sanft gerundet: Knöpfe, Eingaben, Tabellencontainer 6 px (rounded.md); Karten, Kalender, Modals 8 px (rounded.lg); Feature-Karten 12 px; Badges und Meldungen 4 px. Signatur-Formen: 4-px-Linie in Signalrot unter der Navigation und über dem Footer, ellipsenförmige Wellenkante (`clip-path: ellipse`) am Footer und an Abschnittsübergängen, Rot-Gold-Verlaufsstreifen (4 px) oben auf Feature-Karten.

## Components

### Buttons
Klare, rechteckig-weiche Textknöpfe, 600er Gewicht, 16 px.
- **Shape:** 6 px Radius, 8×16 px Innenabstand, Icon + Text mit 8 px Abstand.
- **Primary:** Signalrot, weiß; Hover Signalrot tief. **Secondary:** Schiefernavy → Nachtblau. **Outline:** weiß, Navy-Nebel-Rahmen, Nachtblau-Text, Hover Navy-Dunst. **Outline invers:** weißer Rahmen auf Nachtblau.
- **Danger Outline:** weiß, Rahmen danger-border, Text danger-red-deep, Hover rötliche Tönung. **Danger (voll):** Gefahrrot, weiß – nur im letzten Bestätigungsschritt (Bestätigungsdialog, Ablehnungsdialog, Bestätigungsseite eines Token-Links).
- **Compact:** Modifikator, 12 px seitlich; mobil 10 px vertikal (44 px Touch-Ziel), ab sm 6 px.
- **Icon-Knöpfe:** 32×32 px, grauer Rahmen; Gefahr-Variante rot getönt.
- **Focus:** Ring 2 px Signalrot 30 % mit 2 px weißem Offset; global zusätzlich `:focus-visible`-Outline 2 px Fokusrot.
- **Disabled:** 60 % Deckkraft, `cursor: not-allowed`.

### Zeilenaktionen in Admin-Listen
- Textknöpfe mit `btn-compact`: Bearbeiten/Ansehen = Outline, primäre Aktion der Zeile = Primary, Löschen/Schließen = Danger Outline.
- Voll roter Danger-Knopf erscheint erst im Bestätigungsdialog.
- Icon-Knöpfe (32 px) nur in dichten Tabellen und für +/× in Anmeldelisten.

### Seitenkopf
- **Öffentlich:** PageHeader-Banner – Nachtblau-Verlauf (135°) mit Foto 16 % und Rautenmuster 14 %, Titel weiß (Display), Untertitel Navy-Pale, max. 42rem breit.
- **Admin / Mitglieder:** kein Banner. BackLink (Signalrot tief, Pfeil links 16 px) über einer schlichten h1 (Headline, mt-4), Untertitel 1rem Textgrau mit 8 px Abstand und Schlusspunkt. Admin-Seiten `max-w-7xl` auf Flächengrau.
- **Admin-Seitenkopf** (`AdminPageHeader`, einzige Implementierung): Die Anlege-Aktion steht rechts neben Titel und Untertitel (unten bündig), mobil volle Breite darunter. Beschriftung „Neuer …“ / „Neue …“ bzw. „Dokument hochladen“; eine Nebenaktion („Mitglied einladen“) steht als Outline links daneben.
- **Eyebrow-Badge** (`.hero-eyebrow`, einzige Implementierung): Pille mit Gold-Text in Versalien (0.8rem, ab sm 0.85rem, Laufweite 0.16em) auf 8 % Weiß, Ziel-Icon 16 px links. Immer `inline-flex`, Icon und Text auf einer Linie, Text linksbündig mit ausgewogenem Umbruch – auch in zentrierten Bereichen. Nur auf dunklen Flächen (Startseiten-Hero, PageHeader, Login-Panel), mobil ausgeblendet.
- **Token-Seiten:** TokenPageShell (weiße Karte, `max-w-3xl`, h1 1.5rem) und TokenPageLink als Rückweg.

### Dialoge (Modal)
- Anlegen, Hochladen und Einladen geschehen immer in einem Dialog, nie in fest eingebauten Formular-Karten über der Liste.
- Fußleiste `.modal-actions`: Haarlinie oben, „Abbrechen“ (Outline) links von der Hauptaktion, beide rechtsbündig; mobil gestapelt in voller Breite und 44 px hoch, in DOM-Reihenfolge (Fokus = Sichtreihenfolge).
- Fehler zur Eingabe erscheinen als AlertBox im Dialog, nicht hinter dem Overlay.

### Dashboard-Kacheln
- Weiße Karte mit Haarlinie, Hover `shadow-md`. Linien-Icon 24 px in 40-px-Kachel (8 px Radius, Navy-Dunst-Fläche, Schiefernavy-Strich) links neben dem Titel. Keine Emojis.

### Cards / Containers
- **Corner Style:** 8 px; Feature 12 px.
- **Background:** weiß auf Seiten- oder Flächengrau.
- **Shadow Strategy:** siehe Elevation & Depth.
- **Border:** keiner, außer Feature-Karte (Haarlinie + Rot-Gold-Streifen) und Tabellen-Container.
- **Internal Padding:** Karte 24 → 32 px, Kompaktkarte 16 → 24 px.

### Inputs / Fields
- **Style:** weiß, 1 px Leisegrau-Rahmen, 6 px Radius, 10×12 px (ab sm 8×12 px), Platzhalter kursiv Textgrau.
- **Focus:** Rahmen Signalrot plus die globale `:focus-visible`-Outline – dieselbe Fokusfarbe wie bei Knöpfen und Links. Kein Blau.
- **Datei-Feld:** `.form-file`; der Auswahlknopf ist als Outline-Knopf gestaltet.
- **Checkbox:** `.form-checkbox`, 20 px, `accent-color` Signalrot.
- **Disabled:** 50 % Deckkraft.
- **Upload-Zone:** gestrichelter 2-px-Rahmen, Flächengrau; aktiv rot getönt.

### Meldungen (AlertBox)
- Rahmen 1 px, Radius 4 px, 12×16 px: Fehler rot (role="alert"), Erfolg grün, Warnung gelb (role="status"). Mehrere Meldungen als Liste.

### Badges
- 4 px Radius, 2×8 px, 1rem/500, getönte Fläche mit dunkler Schrift derselben Farbfamilie (Blau öffentlich, Amber Mitglieder, Grau verborgen; Status Grau/Amber/Grün/Rot).

### Leerzustände
- `.empty-state`: zentriert, 48 px (ab sm 64 px) vertikal. Linien-Illustration (SVG, `currentColor`, niedrige Deckkraft) mit `.empty-state-icon` – 80 px, ab sm 96 px, Stahlblau, 16 px Abstand. Text Leisegrau, 1rem → 1.125rem ab sm, 500.

### Navigation
- Weiß, sticky, `shadow-sm`, 4-px-Signalrot-Unterkante. Logo + Vereinsname (700) links.
- Links: Versalien, 600, Nachtblau; Hover und aktiv Signalrot tief, aktiv mit 2-px-Unterstrich in Signalrot.
- Ab xl (1280 px) horizontal, darunter Burger-Menü mit Klappliste (Links 6 px gerundet, Versalien).

### Footer
- Nachtblau mit Wellenkante und 4-px-Signalrot-Oberkante; Überschriften Gold, Links Navy-Pale mit Gold-Hover, mobil 44 px Zielhöhe.

### Kalender
- FullCalendar in weißer Karte (8 px, `shadow-sm`). Eintragsarten über linke 3-px-Kante: eigene Termine Schiefernavy/Signalrot, Fremdtermine Gold-Pale/Gold, Abwesenheiten grau gestreift mit gestrichelter Kante; Kollisionen Bernstein. Heute: Gold-Tönung 14 %.

## Do's and Don'ts

### Do:
- **Do** Zeilenaktionen in Admin-Listen als Textknöpfe mit `btn-compact` setzen: Bearbeiten/Ansehen = `btn-outline`, primäre Aktion = `btn-primary`, Löschen/Schließen = `btn-danger-outline`.
- **Do** den voll roten `btn-danger` nur im Bestätigungsdialog verwenden.
- **Do** Icon-Knöpfe (`btn-icon`, `btn-icon-danger`, 32 px) nur in dichten Tabellen und für +/× in Anmeldelisten einsetzen.
- **Do** öffentliche Seiten mit dem PageHeader-Banner eröffnen; Admin- und Mitgliederseiten mit BackLink über einer schlichten h1 und Untertitel `text-base text-gray-600 mt-2` mit Schlusspunkt.
- **Do** Admin-Seiten auf `max-w-7xl` begrenzen.
- **Do** Leerzustände mit `.empty-state` und Illustration (`.empty-state-icon`) bauen, Text `text-gray-500 text-base sm:text-lg font-medium`.
- **Do** Fehler und Erfolg immer über AlertBox ausgeben.
- **Do** Token-Seiten über TokenPageShell und TokenPageLink aufbauen.
- **Do** „–“ für Zeitspannen und leere Werte, „…“ ohne Leerzeichen und deutsche Anführungszeichen „…“ verwenden.
- **Do** Checkboxen über `.form-checkbox` (accent-color Signalrot) gestalten.
- **Do** Admin-Seiten über `AdminPageHeader` eröffnen und die Anlege-Aktion rechts im Kopf platzieren; das Formular öffnet als Dialog mit `.modal-actions`.
- **Do** Icons aus `components/icons.tsx` (Linien-Icons, `currentColor`) verwenden.
- **Do** Text, der in Versalien erscheint (Eyebrow, mobiles Menü), über `<VersalText>` führen: sichtbar „ẞ“ statt „SS“, für Screenreader und Sprachsteuerung bleibt „ß“.
- **Do** die Desktop-Navigation erst ab xl (1280 px) zeigen, darunter das Burger-Menü.
- **Do** mobile Touch-Ziele auf 44 px halten (`btn-compact`, Footer-Links, Burger).

### Don't:
- **Don't** Fehler- oder Erfolgsmeldungen als rohen roten oder grünen Text ausgeben.
- **Don't** den voll roten `btn-danger` als Zeilenaktion in Listen verwenden.
- **Don't** Symbolknöpfe für Bearbeiten/Löschen in Mobil-Karten oder normalen Listen einsetzen.
- **Don't** Admin- oder Mitgliederseiten mit dem dunklen PageHeader-Banner versehen.
- **Don't** Markenrot für destruktive Aktionen oder Gefahrrot für Handlungsaufforderungen verwenden.
- **Don't** Bedien- oder Lesetext unter 16 px setzen.
- **Don't** Emojis als Icons oder Bedienelemente einsetzen (auch nicht ✕, ↑, ↓).
- **Don't** blaue Fokusringe oder eigene Fokusfarben je Komponente einführen.
- **Don't** „...“ aus drei Punkten, " … " mit Leerzeichen, Bindestrich statt „–“ oder englische Anführungszeichen im Text verwenden.
