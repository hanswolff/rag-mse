import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import GuestConfirmationPage from "@/app/gastanmeldung/bestaetigen/[token]/page";

const mockFetch = jest.fn();
global.fetch = mockFetch as jest.MockedFunction<typeof fetch>;

function jsonResponse(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

const STATUS = {
  name: "Erika Gast",
  event: { title: "Lehrgang Pistole", date: "2026-12-20", timeFrom: "10:00", timeTo: "12:00", location: "Stand 1" },
};

async function renderPage() {
  await act(async () => {
    render(<GuestConfirmationPage params={Promise.resolve({ token: "abc123" })} />);
  });
  await waitFor(() => expect(screen.queryByText("Laden…")).not.toBeInTheDocument());
}

describe("GuestConfirmationPage", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it("shows the event and a confirm button without confirming on page load", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(200, STATUS));

    await renderPage();

    expect(screen.getByText("Lehrgang Pistole")).toBeInTheDocument();
    expect(screen.getByText("20.12.2026")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Anmeldung bestätigen" })).toBeInTheDocument();
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch.mock.calls[0][0]).toBe("/api/gastanmeldung/bestaetigen/abc123");
    expect(mockFetch.mock.calls[0][1]?.method).toBeUndefined();
  });

  it("confirms only after the button is clicked", async () => {
    mockFetch
      .mockResolvedValueOnce(jsonResponse(200, STATUS))
      .mockResolvedValueOnce(jsonResponse(200, { message: "Vielen Dank! Ihre Anmeldung ist bestätigt." }));

    await renderPage();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Anmeldung bestätigen" }));
    });

    expect(mockFetch).toHaveBeenLastCalledWith(
      "/api/gastanmeldung/bestaetigen/abc123",
      expect.objectContaining({ method: "POST" })
    );
    await waitFor(() => expect(screen.getByText("Vielen Dank! Ihre Anmeldung ist bestätigt.")).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Anmeldung bestätigen" })).not.toBeInTheDocument();
  });

  it("shows a friendly error for used or unknown links", async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse(404, { error: "Dieser Link ist ungültig oder wurde bereits verwendet." })
    );

    await renderPage();

    expect(screen.getByRole("alert")).toHaveTextContent("Dieser Link ist ungültig oder wurde bereits verwendet.");
    expect(screen.queryByRole("button", { name: "Anmeldung bestätigen" })).not.toBeInTheDocument();
  });

  it("shows a friendly error page for expired links", async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse(410, { error: "Dieser Link ist abgelaufen. Bitte melden Sie sich auf der Terminseite erneut an." })
    );

    await renderPage();

    expect(screen.getByRole("alert")).toHaveTextContent("Dieser Link ist abgelaufen.");
    expect(screen.getByRole("link", { name: "Zur Termin-Übersicht" })).toHaveAttribute("href", "/termine");
  });
});
