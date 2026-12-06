import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import GuestWithdrawalPage from "@/app/gastanmeldung/zurueckziehen/[token]/page";

const mockFetch = jest.fn();
global.fetch = mockFetch as jest.MockedFunction<typeof fetch>;

function jsonResponse(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

const STATUS = {
  name: "Erika Gast",
  event: { title: "Lehrgang Pistole", date: "2026-12-20", timeFrom: "10:00", timeTo: "12:00", location: "Stand 1" },
};
const INVALID = "Dieser Link ist ungültig oder abgelaufen.";
const WITHDRAWN = "Ihre Anmeldung wurde zurückgezogen. Sie erhalten eine Bestätigung per E-Mail.";

async function renderPage() {
  await act(async () => {
    render(<GuestWithdrawalPage params={Promise.resolve({ token: "abc123" })} />);
  });
  await waitFor(() => expect(screen.queryByText("Laden…")).not.toBeInTheDocument());
}

describe("GuestWithdrawalPage", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it("shows the guest name, the event and a withdraw button without withdrawing on page load", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(200, STATUS));

    await renderPage();

    expect(screen.getByRole("heading", { name: "Gastanmeldung zurückziehen" })).toBeInTheDocument();
    expect(screen.getByText(/Hallo Erika Gast, möchten Sie Ihre Anmeldung/)).toBeInTheDocument();
    expect(screen.getByText("Lehrgang Pistole")).toBeInTheDocument();
    expect(screen.getByText("20.12.2026")).toBeInTheDocument();
    expect(screen.getByText("Stand 1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Anmeldung zurückziehen" })).toBeInTheDocument();
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch.mock.calls[0][0]).toBe("/api/gastanmeldung/zurueckziehen/abc123");
    expect(mockFetch.mock.calls[0][1]?.method).toBeUndefined();
  });

  it("withdraws only after the button is clicked and then hides the button", async () => {
    mockFetch
      .mockResolvedValueOnce(jsonResponse(200, STATUS))
      .mockResolvedValueOnce(jsonResponse(200, { message: WITHDRAWN }));

    await renderPage();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Anmeldung zurückziehen" }));
    });

    expect(mockFetch).toHaveBeenLastCalledWith(
      "/api/gastanmeldung/zurueckziehen/abc123",
      expect.objectContaining({ method: "POST" })
    );
    await waitFor(() => expect(screen.getByText(WITHDRAWN)).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Anmeldung zurückziehen" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Zur Termin-Übersicht" })).toHaveAttribute("href", "/termine");
  });

  it("shows a friendly hint without details for invalid or expired links", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(404, { error: INVALID }));

    await renderPage();

    expect(screen.getByRole("alert")).toHaveTextContent(INVALID);
    expect(screen.queryByText("Lehrgang Pistole")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Anmeldung zurückziehen" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Zur Termin-Übersicht" })).toHaveAttribute("href", "/termine");
  });

  it("keeps the event visible and shows the hint when the withdrawal fails meanwhile", async () => {
    mockFetch
      .mockResolvedValueOnce(jsonResponse(200, STATUS))
      .mockResolvedValueOnce(jsonResponse(404, { error: INVALID }));

    await renderPage();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Anmeldung zurückziehen" }));
    });

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(INVALID));
    expect(screen.getByText("Lehrgang Pistole")).toBeInTheDocument();
  });
});
