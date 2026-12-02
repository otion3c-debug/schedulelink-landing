"use client";

import { useState } from "react";
import { api } from "@/lib/api";

/*
 * Dashboard action: create an OtionMeet link for a confirmed booking.
 *
 * Backend contract (built + deployed by Diego — do not re-create here):
 *   POST /bookings/{bookingId}/create-otionmeet-link  (owner JWT, no body)
 *   200 { success, meeting_link, room_name, booking_attached, reused }
 *   401 missing auth · 403 not owner · 404 booking not found
 *   409 booking not confirmed · 502 OtionMeet unreachable
 *
 * The link is participant-safe by construction — no host key ever appears
 * in it, and we never append anything client-side.
 */

const COPIED_RESET_MS = 2000;
const COPY_ERROR = "Couldn't copy — select the link and copy manually.";

type LinkResponse = {
  success: boolean;
  meeting_link: string;
  room_name?: string;
  booking_attached?: boolean;
  reused?: boolean;
};

export default function OtionMeetLink({
  bookingId,
  existingLink,
}: {
  bookingId: string;
  existingLink?: string | null;
}) {
  const [link, setLink] = useState<string | null>(existingLink || null);
  const [creating, setCreating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmLine, setConfirmLine] = useState<string | null>(null);

  const createLink = async () => {
    if (creating) return; // guard double-clicks while a request is in flight
    setCreating(true);
    setError(null);
    setConfirmLine(null);
    try {
      const data = await api<LinkResponse>(
        `/bookings/${bookingId}/create-otionmeet-link`,
        { method: "POST", body: JSON.stringify({}) },
      );
      setLink(data.meeting_link);
      setConfirmLine(
        data.reused
          ? "Existing meeting link retrieved — no new room was created."
          : "Meeting link added to the calendar invite.",
      );
    } catch (e: any) {
      if (e?.status === 401 || e?.status === 403) {
        // Session issue — route the user back to sign-in.
        window.location.href = "/login";
        return;
      }
      if (e?.status === 409) setError("This booking isn't confirmed.");
      else if (e?.status === 502) setError("Couldn't reach OtionMeet right now. Try again.");
      else if (e?.status === 404) setError("Booking not found.");
      else setError("Could not reach the server.");
    } finally {
      setCreating(false);
    }
  };

  const copyLink = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), COPIED_RESET_MS);
    } catch {
      setError(COPY_ERROR);
    }
  };

  const selectAll = (event: React.SyntheticEvent<HTMLInputElement>) => {
    event.currentTarget.select();
  };

  if (!link) {
    return (
      <div className="mt-1">
        <button
          onClick={createLink}
          disabled={creating}
          className="text-xs font-medium text-secondary-600 hover:underline disabled:opacity-50"
          style={{ minHeight: 44 }} // 44px tap target
          aria-label="Create OtionMeet link"
        >
          {creating ? "Creating…" : "Create OtionMeet link"}
        </button>
        {error && <div className="text-xs text-red-600 mt-1" role="alert">{error}</div>}
      </div>
    );
  }

  return (
    <div className="mt-2 w-full">
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={link}
          readOnly
          onFocus={selectAll}
          onClick={selectAll}
          aria-label="Meeting invite link"
          className="input flex-1 min-w-0 text-xs"
        />
        <button
          onClick={copyLink}
          className="text-xs font-medium text-secondary-600 hover:underline whitespace-nowrap"
          style={{ minHeight: 44 }}
          aria-label="Copy meeting link"
        >
          {copied ? "Copied ✓" : "Copy"}
        </button>
      </div>
      {confirmLine && (
        <div className="text-xs text-green-700 mt-1" role="status">{confirmLine}</div>
      )}
      {error && <div className="text-xs text-red-600 mt-1" role="alert">{error}</div>}
    </div>
  );
}
