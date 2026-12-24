/** The guests' screens, by view, each a chunk of its own: a stranger who looks at the tours loads no part of a cancel. */
import type { ComponentType } from "react";

import type { PublicPort } from "../data/public/port.ts";
import { piece } from "../lib/pieces.tsx";
import type { CustomerView } from "../surface-nav.ts";

export interface GuestProps {
  port: PublicPort;
  /** The screen's own part of the address (a tour's word, a departure's id), or null. */
  rest: string | null;
}
export const GUEST_SCREENS: Record<CustomerView, ComponentType<GuestProps>> = {
  // guest
  tours: piece(() => import("../screens/guest/Tours.tsx")),
  tour: piece(() => import("../screens/guest/Tour.tsx")),
  book: piece(() => import("../screens/guest/Book.tsx")),
  booking: piece(() => import("../screens/guest/Booking.tsx")),
  move: piece(() => import("../screens/guest/Move.tsx")),
  cancel: piece(() => import("../screens/guest/Cancel.tsx")),
  // calloff
  choose: piece(() => import("../screens/calloff/Choose.tsx")),
  // guest
  offer: piece(() => import("../screens/guest/Offer.tsx")),
  request: piece(() => import("../screens/guest/Request.tsx")),
  // supplier
  part: piece(() => import("../screens/supplier/Part.tsx")),
  // guest
  waiting: piece(() => import("../screens/guest/Waiting.tsx")),
  mine: piece(() => import("../screens/guest/Mine.tsx")),
  legal: piece(() => import("../screens/guest/LegalText.tsx")),
};
