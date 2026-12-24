/**
 * The staff screens, by view; each is a chunk of its own, and a file in the folder of the part it belongs to
 * (`src/screens/<part>/`). A screen is a default export that takes `ScreenProps`; its address is in `src/surface-nav.ts`.
 */
import type { ComponentType } from "react";

import { piece } from "../lib/pieces.tsx";
import type { StaffPort } from "../staff/port.ts";
import type { StaffView } from "../surface-nav.ts";

export interface ScreenProps {
  port: StaffPort;
  /** The screen's own part of the address (a row's id), or null. */
  rest: string | null;
}
export const STAFF_SCREENS: Record<StaffView, ComponentType<ScreenProps>> = {
  // office
  today: piece(() => import("../screens/office/Today.tsx")),
  week: piece(() => import("../screens/office/Week.tsx")),
  departure: piece(() => import("../screens/office/Departure.tsx")),
  weekly: piece(() => import("../screens/office/Weekly.tsx")),
  bookings: piece(() => import("../screens/office/Bookings.tsx")),
  booking: piece(() => import("../screens/office/Booking.tsx")),
  programs: piece(() => import("../screens/office/Programs.tsx")),
  program: piece(() => import("../screens/office/Program.tsx")),
  costs: piece(() => import("../screens/office/Costs.tsx")),
  suppliers: piece(() => import("../screens/office/Suppliers.tsx")),
  guides: piece(() => import("../screens/office/Guides.tsx")),
  // calloff
  decide: piece(() => import("../screens/calloff/Decide.tsx")),
  calloff: piece(() => import("../screens/calloff/CallOff.tsx")),
  change: piece(() => import("../screens/calloff/Change.tsx")),
  waitlist: piece(() => import("../screens/calloff/WaitingList.tsx")),
  messages: piece(() => import("../screens/calloff/Messages.tsx")),
  // guide
  mytours: piece(() => import("../screens/guide/MyTours.tsx")),
  guestlist: piece(() => import("../screens/guide/GuestList.tsx")),
  scan: piece(() => import("../screens/guide/Scan.tsx")),
  mypay: piece(() => import("../screens/guide/MyPay.tsx")),
  // desk
  desk: piece(() => import("../screens/desk/Desk.tsx")),
  requests: piece(() => import("../screens/desk/Requests.tsx")),
  // money
  payments: piece(() => import("../screens/money/Payments.tsx")),
  // reseller
  resellers: piece(() => import("../screens/reseller/Resellers.tsx")),
  statements: piece(() => import("../screens/reseller/Statements.tsx")),
  // figures
  profit: piece(() => import("../screens/figures/Profit.tsx")),
  reports: piece(() => import("../screens/figures/Reports.tsx")),
  // setup
  setup: piece(() => import("../screens/setup/SetUp.tsx")),
  settings: piece(() => import("../screens/setup/Settings.tsx")),
  points: piece(() => import("../screens/setup/MeetingPoints.tsx")),
  vehicles: piece(() => import("../screens/setup/Vehicles.tsx")),
  closures: piece(() => import("../screens/setup/Closures.tsx")),
};
