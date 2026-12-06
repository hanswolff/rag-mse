import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useSession } from "next-auth/react";
import GuestRegistrationsAdminPage from "@/app/admin/gastanmeldungen/page";
import { ConfirmDialogProvider } from "@/components/confirm-dialog";

jest.mock("next-auth/react", () => ({
  useSession: jest.fn(),
}));

const RESPONSE = {
  registrations: [
    {
      id: "g1",
      name: "Erika Gast",
      email: "erika@example.com",
      phone: null,
      status: "PENDING",
      rejectionReason: null,
      decidable: true,
      createdAt: "2026-12-01T10:00:00.000Z",
      confirmedAt: "2026-12-01T10:05:00.000Z",
      decidedAt: null,
      decidedByName: null,
      event: { id: "e1", title: "Lehrgang Pistole", date: "2026-12-20", timeFrom: "10:00", timeTo: "12:00", location: "Stand" },
    },
  ],
  total: 1,
  events: [{ id: "e1", title: "Lehrgang Pistole", date: "2026-12-20", timeFrom: "10:00" }],
};

const originalFetch = global.fetch;

function session(role: string) {
  (useSession as jest.Mock).mockReturnValue({
    data: { user: { id: "u1", name: "Anna", email: "anna@example.com", role } },
    status: "authenticated",
  });
}

function renderPage() {
  return render(
    <ConfirmDialogProvider>
      <GuestRegistrationsAdminPage />
    </ConfirmDialogProvider>
  );
}

let fetchMock: jest.Mock;

beforeEach(() => {
  fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => RESPONSE });
  global.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  global.fetch = originalFetch;
});

function requestedUrls(): string[] {
  return fetchMock.mock.calls.map(([url]) => url as string);
}

describe("/admin/gastanmeldungen", () => {
  it("lädt standardmäßig offene Gastanmeldungen kommender Termine und zeigt Aktionen für Administratoren", async () => {
    session("ADMIN");
    renderPage();

    expect(await screen.findByText("Erika Gast")).toBeInTheDocument();
    expect(requestedUrls()).toEqual(["/api/admin/gastanmeldungen?status=PENDING"]);
    expect(screen.getByLabelText("Zustand")).toHaveValue("PENDING");
    expect(screen.getByRole("link", { name: /Lehrgang Pistole/ })).toHaveAttribute("href", "/termine/e1");
    expect(screen.getByRole("button", { name: "Erika Gast: zulassen" })).toBeInTheDocument();
  });

  it("filtert nach Zustand, Termin und vergangenen Terminen", async () => {
    session("ADMIN");
    renderPage();
    await screen.findByText("Erika Gast");

    await userEvent.selectOptions(screen.getByLabelText("Zustand"), "ALL");
    await waitFor(() => expect(requestedUrls()).toContain("/api/admin/gastanmeldungen?status=ALL"));

    await userEvent.selectOptions(screen.getByLabelText("Termin"), "e1");
    await waitFor(() => expect(requestedUrls()).toContain("/api/admin/gastanmeldungen?status=ALL&eventId=e1"));

    await userEvent.click(screen.getByLabelText("Vergangene Termine einbeziehen"));
    await waitFor(() => expect(requestedUrls()).toContain("/api/admin/gastanmeldungen?status=ALL&vergangene=1"));
  });

  it("zeigt Prüfern die Liste ohne Aktionen", async () => {
    session("AUDITOR");
    renderPage();

    expect(await screen.findByText("erika@example.com")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /zulassen|ablehnen|löschen/ })).not.toBeInTheDocument();
  });
});
