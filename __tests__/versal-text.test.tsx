import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { VersalText } from "@/components/versal-text";

describe("VersalText", () => {
  it("zeigt ẞ sichtbar und liefert Screenreadern das Original mit ß", () => {
    const { container } = render(<VersalText>Schießsport</VersalText>);
    expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent("Schieẞsport");
    expect(screen.getByText("Schießsport")).toHaveClass("sr-only");
  });

  it("rendert Text ohne ß unverändert", () => {
    const { container } = render(<VersalText>Formulare</VersalText>);
    expect(container.innerHTML).toBe("Formulare");
  });
});
