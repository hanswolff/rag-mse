import { versal } from "@/lib/versal";

describe("versal", () => {
  it("ersetzt ß durch das große Eszett", () => {
    expect(versal("RAG Schießsport MSE")).toBe("RAG Schieẞsport MSE");
  });

  it("lässt Text ohne ß unverändert", () => {
    expect(versal("Über uns")).toBe("Über uns");
  });

  it("bleibt beim Großschreiben ein ẞ", () => {
    expect(versal("Schießen").toUpperCase()).toBe("SCHIEẞEN");
  });
});
