import { formatDate, formatTime } from "@/lib/date-utils";

export interface GuestEventSummaryData {
  title: string | null;
  date: string;
  timeFrom: string;
  timeTo: string;
  location: string;
}

export function GuestEventSummary({ event }: { event: GuestEventSummaryData }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-gray-800">
      {event.title && (
        <>
          <dt className="font-semibold">Termin</dt>
          <dd>{event.title}</dd>
        </>
      )}
      <dt className="font-semibold">Datum</dt>
      <dd>{formatDate(event.date)}</dd>
      <dt className="font-semibold">Uhrzeit</dt>
      <dd>{formatTime(event.timeFrom)} – {formatTime(event.timeTo)}</dd>
      <dt className="font-semibold">Ort</dt>
      <dd>{event.location}</dd>
    </dl>
  );
}
