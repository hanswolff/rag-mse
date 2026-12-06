import { versal } from "@/lib/versal";

/**
 * Text für Versalien-Darstellung: sichtbar mit großem „ẞ“, für Screenreader und
 * Sprachsteuerung unverändert mit „ß“ (label-in-name bleibt erhalten).
 */
export function VersalText({ children }: { children: string }) {
  const display = versal(children);
  if (display === children) {
    return <>{children}</>;
  }
  return (
    <>
      <span aria-hidden="true">{display}</span>
      <span className="sr-only">{children}</span>
    </>
  );
}
