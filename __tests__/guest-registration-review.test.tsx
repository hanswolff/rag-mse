import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfirmDialogProvider } from "@/components/confirm-dialog";
import { GuestRegistrationReviewList, GuestRejectionDialog } from "@/components/guest-registration-review";
import {
  useGuestRegistrationReview,
  validateRejectionReason,
  type ReviewableGuestRegistration,
} from "@/lib/use-guest-registration-review";

function registration(overrides: Partial<ReviewableGuestRegistration> = {}): ReviewableGuestRegistration {
  return {
    id: "g1",
    name: "Erika Gast",
    email: "erika@example.com",
    phone: "0171 1234567",
    status: "PENDING",
    rejectionReason: null,
    decidable: true,
    createdAt: "2026-12-01T10:00:00.000Z",
    confirmedAt: "2026-12-01T10:05:00.000Z",
    decidedAt: null,
    decidedByName: null,
    ...overrides,
  };
}

function Harness({
  registrations,
  canManage = true,
  onChanged = jest.fn(),
}: {
  registrations: ReviewableGuestRegistration[];
  canManage?: boolean;
  onChanged?: () => void;
}) {
  const review = useGuestRegistrationReview(onChanged);
  return (
    <>
      <p role="status">{review.success}</p>
      <p role="alert">{review.error}</p>
      <GuestRegistrationReviewList
        registrations={registrations}
        review={review}
        canManage={canManage}
        emptyMessage="Leer"
      />
      <GuestRejectionDialog review={review} />
    </>
  );
}

function renderHarness(props: Parameters<typeof Harness>[0]) {
  return render(
    <ConfirmDialogProvider>
      <Harness {...props} />
    </ConfirmDialogProvider>
  );
}

const originalFetch = global.fetch;

function mockFetch(body: unknown = { changed: true }, ok = true, status = 200) {
  const fetchMock = jest.fn().mockResolvedValue({ ok, status, json: async () => body });
  global.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

afterEach(() => {
  global.fetch = originalFetch;
});

describe("GuestRegistrationReviewList", () => {
  it("zeigt Zustand, Kontaktdaten und je Zustand passende Aktionen", () => {
    renderHarness({
      registrations: [
        registration(),
        registration({ id: "g2", name: "Zugelassen", status: "APPROVED" }),
        registration({ id: "g3", name: "Abgelehnt", status: "REJECTED", rejectionReason: "Kein Platz frei" }),
        registration({ id: "g4", name: "Unbestätigt", status: "UNCONFIRMED", decidable: false }),
      ],
    });

    const [pending, approved, rejected, unconfirmed] = screen.getAllByTestId("guest-registration-row");

    expect(within(pending).getByText("Offen")).toBeInTheDocument();
    expect(within(pending).getByRole("link", { name: "erika@example.com" })).toHaveAttribute("href", "mailto:erika@example.com");
    expect(within(pending).getByText("0171 1234567")).toBeInTheDocument();
    expect(within(pending).getByRole("button", { name: "Erika Gast: zulassen" })).toBeInTheDocument();
    expect(within(pending).getByRole("button", { name: "Erika Gast: ablehnen" })).toBeInTheDocument();

    expect(within(approved).queryByRole("button", { name: /zulassen/ })).not.toBeInTheDocument();
    expect(within(approved).getByRole("button", { name: /ablehnen/ })).toBeInTheDocument();

    expect(within(rejected).getByText("Kein Platz frei")).toBeInTheDocument();
    expect(within(rejected).getByRole("button", { name: /zulassen/ })).toBeInTheDocument();
    expect(within(rejected).queryByRole("button", { name: /ablehnen/ })).not.toBeInTheDocument();

    expect(within(unconfirmed).queryByRole("button", { name: /zulassen|ablehnen/ })).not.toBeInTheDocument();
    expect(within(unconfirmed).getByRole("button", { name: /löschen/ })).toBeInTheDocument();
  });

  it("zeigt Prüfern keine Aktionen", () => {
    renderHarness({ registrations: [registration()], canManage: false });

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText("erika@example.com")).toBeInTheDocument();
  });

  it("zeigt die Leermeldung", () => {
    renderHarness({ registrations: [] });

    expect(screen.getByText("Leer")).toBeInTheDocument();
  });
});

describe("Zulassen, Ablehnen, Löschen", () => {
  it("lässt per PATCH zu und meldet den Erfolg", async () => {
    const fetchMock = mockFetch();
    const onChanged = jest.fn();
    const changed = jest.fn();
    window.addEventListener("guest-registrations-changed", changed);
    renderHarness({ registrations: [registration()], onChanged });

    await userEvent.click(screen.getByRole("button", { name: "Erika Gast: zulassen" }));

    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/gastanmeldungen/g1",
      expect.objectContaining({ method: "PATCH", body: JSON.stringify({ decision: "APPROVED" }) })
    );
    await waitFor(() => expect(screen.getByTestId("guest-registration-list")).toHaveFocus());
    expect(screen.getByRole("status")).toHaveTextContent("Gastanmeldung zugelassen");
    expect(changed).toHaveBeenCalled();
    window.removeEventListener("guest-registrations-changed", changed);
  });

  it("verlangt im Ablehnungsdialog einen Grund, weist auf die Weitergabe hin und sendet ihn getrimmt", async () => {
    const fetchMock = mockFetch();
    renderHarness({ registrations: [registration()] });

    await userEvent.click(screen.getByRole("button", { name: "Erika Gast: ablehnen" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Der Grund wird dem Gast so mitgeteilt\./)).toBeInTheDocument();
    const textarea = within(dialog).getByLabelText("Ablehnungsgrund");
    expect(textarea).toHaveFocus();
    expect(textarea).toHaveAttribute("maxLength", "500");
    expect(textarea).not.toHaveAttribute("aria-invalid");

    await userEvent.click(within(dialog).getByRole("button", { name: "Ablehnen" }));
    expect(within(dialog).getByText("Bitte einen Ablehnungsgrund angeben.")).toBeInTheDocument();
    expect(textarea).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock).not.toHaveBeenCalled();

    await userEvent.type(within(dialog).getByLabelText("Ablehnungsgrund"), "  Ausgebucht  ");
    await userEvent.click(within(dialog).getByRole("button", { name: "Ablehnen" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByTestId("guest-registration-list")).toHaveFocus());
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/gastanmeldungen/g1",
      expect.objectContaining({ method: "PATCH", body: JSON.stringify({ decision: "REJECTED", reason: "Ausgebucht" }) })
    );
  });

  it("zeigt Serverfehler im Ablehnungsdialog, lässt ihn offen und lädt die Liste neu", async () => {
    mockFetch({ error: "Der Termin hat bereits begonnen" }, false, 409);
    const onChanged = jest.fn();
    renderHarness({ registrations: [registration()], onChanged });

    await userEvent.click(screen.getByRole("button", { name: "Erika Gast: ablehnen" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Ablehnungsgrund"), "Grund");
    await userEvent.click(within(dialog).getByRole("button", { name: "Ablehnen" }));

    expect(await within(dialog).findByText("Der Termin hat bereits begonnen")).toBeInTheDocument();
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it("lädt bei sonstigen Fehlern nicht neu", async () => {
    mockFetch({ error: "Serverfehler" }, false, 500);
    const onChanged = jest.fn();
    renderHarness({ registrations: [registration()], onChanged });

    await userEvent.click(screen.getByRole("button", { name: "Erika Gast: zulassen" }));

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Serverfehler"));
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("löscht erst nach Bestätigung per DELETE", async () => {
    const fetchMock = mockFetch({ success: true });
    renderHarness({ registrations: [registration()] });

    await userEvent.click(screen.getByRole("button", { name: "Erika Gast: löschen" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Der Gast wird nicht benachrichtigt/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Löschen" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/api/admin/gastanmeldungen/g1", expect.objectContaining({ method: "DELETE" }))
    );
  });
});

describe("validateRejectionReason", () => {
  it.each([
    ["", "Bitte einen Ablehnungsgrund angeben."],
    ["   ", "Bitte einen Ablehnungsgrund angeben."],
    ["x".repeat(501), "Der Ablehnungsgrund darf maximal 500 Zeichen lang sein."],
    [` ${"x".repeat(500)} `, null],
  ])("prüft %j", (reason, expected) => {
    expect(validateRejectionReason(reason)).toBe(expected);
  });
});
