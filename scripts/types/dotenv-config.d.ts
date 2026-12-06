// dotenv >=18 liefert die Typen von "dotenv/config" nur noch über "exports"; die
// klassische Auflösung (moduleResolution "node") dieses Builds sieht sie nicht.
// Der Import ist ein reiner Seiteneffekt, eine leere Deklaration genügt.
declare module "dotenv/config";
