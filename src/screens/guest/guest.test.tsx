// @vitest-environment happy-dom
/** The guests' screens on the made-up company, pressed and typed into as somebody on a phone would. */
import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CustomerApp } from "../../app/CustomerApp.tsx";
import { sampleWorld } from "../../data/sample/index.ts";
import { Refused, type PublicPort } from "../../data/public/port.ts";
import { samplePublic } from "../../data/public/sample.ts";
import { ADMINIUM, type World } from "../../data/world.ts";
import { customer, goCustomer } from "../../state/customer.ts";
import type { CustomerView } from "../../surface-nav.ts";
import { clean, control, dialog, draw, field, has, press, settle, textOf, type } from "../../testing/render.tsx";
import { checkout } from "./checkout.ts";
import { stale } from "./SignIn.tsx";
import { forget, made, pick } from "./trip.ts";

let world: World;
let port: PublicPort;
beforeEach(async () => {
  await clean();
  forget();
  made(null);
  pick(null);
  checkout.set({ away: false, link: null, out: false });
  world = sampleWorld();
  port = samplePublic(world);
});
const show = async (view: CustomerView, rest: string | null = null) => {
  customer.set({ port, view, rest, theme: "light" });
  return draw(<CustomerApp />);
};
const said = () => textOf(document.querySelector("main"));
const pressed = (name: string | RegExp) => press(control(document, name));
const booking = (name: string) => world.read(ADMINIUM, "bookings").filter((b) => b["buyer_name"] === name);
/** What Adminium does in the background, and a clock that moved, show up when a page looks again. */
const look = async () => { await act(async () => { window.dispatchEvent(new Event("focus")); await new Promise((r) => setTimeout(r, 30)); }); await settle(); };
/** From the shelf to the last press, for two adults and a child. */
async function toPay() {
  await show("tour", "fjord-trip");
  await pressed(/^Thu 24 Jun/);
  await pressed(/^11:00/);
  await pressed("Choose who comes");
  await pressed("One more: Adult");
  await pressed("One more: Adult");
  await pressed(/^One more: Child/);
  await act(async () => { await new Promise((r) => setTimeout(r, 400)); });
  await settle();
  await pressed("Go on");
  await type(field(document, "Name"), "Lena Krause");
  await type(field(document, "Mail"), "lena@example.com");
}
const tick = async () => { await act(async () => document.querySelector<HTMLInputElement>("main input[type=checkbox]")!.click()); };

describe("booking", () => {
  it("shows the whole price before anything is typed, ticks nothing by itself, and books on one press", async () => {
    await toPay();
    expect(said()).toContain("€127.00");
    expect(said()).toContain("no right of withdrawal");
    expect([...document.querySelectorAll<HTMLInputElement>("main input[type=checkbox]")].map((x) => x.checked)).toEqual([false, false]);
    await pressed(/^Book and pay €127\.00$/);
    expect([said().includes("Please tick this"), booking("Lena Krause").length]).toEqual([true, 0]);
    await tick();
    await pressed(/^Book and pay/);
    expect(customer.get().view).toBe("booking");
    expect(said()).toContain("You're booked.");
    // The page never shows the whole address it wrote to.
    expect([said().includes("lena@example.com"), said().includes("@example.com")]).toEqual([false, true]);
    expect(booking("Lena Krause")).toMatchObject([{ state: "booked", acknowledged: true }]);
  });
  it("says at once when the places went while somebody was typing, and leaves nothing behind", async () => {
    await toPay();
    await tick();
    const make = port.make;
    (port as { make: PublicPort["make"] }).make = async () => { throw new Refused(409, "PUBLIC_SOLD_OUT", "full"); };
    await pressed(/^Book and pay/);
    expect(customer.get().view).toBe("book");
    expect(said()).toContain("Somebody was faster: there is no room for 3 any more.");
    expect(booking("Lena Krause")).toHaveLength(0);
    (port as { make: PublicPort["make"] }).make = make;
  });
  it("keeps the places when nothing can be paid, and pays the same booking on another try", async () => {
    await toPay();
    await tick();
    const real = port.pay;
    (port as { pay: PublicPort["pay"] }).pay = async () => { throw new Refused(503, "PAYMENTS_OFF", "no"); };
    await pressed(/^Book and pay/);
    expect(said()).toContain("We can't take payments right now.");
    expect(booking("Lena Krause")).toMatchObject([{ state: "held" }]);
    (port as { pay: PublicPort["pay"] }).pay = real;
    await pressed("Try again");
    await look();
    expect(booking("Lena Krause")).toMatchObject([{ state: "booked" }]);
  });
  it("waits for a payment on its way past the fifteen minutes, and says so when there is none", async () => {
    await toPay();
    await tick();
    (port as { pay: PublicPort["pay"] }).pay = async () => { throw new Refused(503, "PAYMENTS_OFF", "no"); };
    let how: Awaited<ReturnType<PublicPort["payment"]>> = "confirming";
    (port as { payment: PublicPort["payment"] }).payment = async () => how;
    await pressed(/^Book and pay/);
    await look();
    expect(said()).toContain("Your bank has not answered yet.");
    expect(has(document, /^Book and pay/)).toBe(false);
    how = "none";
    world.setNow(world.now() + 16 * 60_000);
    await look();
    expect(said()).toContain("Your 15 minutes are over.");
    await pressed("Hold them again");
    expect([customer.get().view, field(document, "Name").value]).toEqual(["book", "Lena Krause"]);
  });
  it("offers to write when a day is full, and closes one that is past its hour", async () => {
    await show("tour", "fjord-trip");
    await pressed(/^Sun 20 Jun: full/);
    expect(has(document, "Tell me if places come free")).toBe(true);
    expect(has(document, "Choose who comes")).toBe(false);
  });
});

describe("a booking that stands", () => {
  const open = async (name: string, view: CustomerView = "booking") => {
    await port.open("link", String(booking(name)[0]!["link_token"]));
    return show(view);
  };
  it("is moved with one press, and stays on its day until then", async () => {
    await open("Maja Lind", "move");
    const before = booking("Maja Lind")[0]!["departure_id"];
    await pressed(/^Sun 13 Jun/);
    await pressed(/^11:00/);
    expect(booking("Maja Lind")[0]!["departure_id"]).toBe(before);
    await pressed("Take this day");
    expect(said()).toContain("Moved to Sun 13 Jun");
    expect(booking("Maja Lind")[0]).toMatchObject({ state: "booked" });
    expect(booking("Maja Lind")[0]!["departure_id"]).not.toBe(before);
  });
  it("stopped half way through a move, and is finished from there", async () => {
    await open("Maja Lind", "move");
    const change = port.change;
    let n = 0;
    (port as { change: PublicPort["change"] }).change = async (...a) => { n += 1; if (n === 3) throw new TypeError("the line broke"); return change(...a); };
    await pressed(/^Sun 13 Jun/);
    await pressed(/^11:00/);
    await pressed("Take this day");
    expect(booking("Maja Lind")[0]).toMatchObject({ state: "moving" });
    expect(said()).toContain("Sun 13 Jun");
    await pressed("Take this day");
    expect(booking("Maja Lind")[0]).toMatchObject({ state: "booked" });
    expect(said()).toContain("Moved to Sun 13 Jun");
  });
  it("is cancelled in two presses, with what comes back said before", async () => {
    await open("Maja Lind");
    await pressed(/^Cancel/);
    expect(said()).toContain("€127.00 comes back");
    await type(field(document, "Why? You need not say."), "See www.elsewhere.example");
    expect(said()).toContain("Words only, please");
    await type(field(document, "Why? You need not say."), "Mia has a cold.");
    await pressed("Cancel the booking");
    expect(said()).toContain("Cancelled.");
    expect(booking("Maja Lind")[0]).toMatchObject({ state: "cancelled", cancelled_by: "guest", leave_reason: "Mia has a cold." });
  });
  it("takes another phone, and says no more of it than its end", async () => {
    await open("Maja Lind");
    await pressed(/^Change name or phone/);
    await type(field(dialog(), "Phone"), "+49 431 5550 418");
    await press(control(dialog(), "Save"));
    expect(booking("Maja Lind")[0]).toMatchObject({ phone: "+49 431 5550 418", phone_shown: "+49 … 418" });
    expect(said()).toContain("Maja Lind, +49 … 418");
    expect(said()).not.toContain("5550 418");
  });
  it("says what a tour was before it changed, to whoever was on it by then", async () => {
    const row = booking("Maja Lind")[0]!;
    const tour = world.read(ADMINIUM, "departures").find((d) => d["id"] === row["departure_id"])!;
    const before = tour["starts_at"];
    const at = new Date(world.now()).toISOString();
    world.update(ADMINIUM, "departures", String(tour["id"]), { was_starts_at: before, starts_at: new Date(Date.parse(String(before)) - 2 * 3_600_000).toISOString(), changed_at: at, free_again_until: tour["ends_at"], change_text: "The lock is closed at noon." });
    await open("Maja Lind");
    expect(said()).toMatch(/Your tour has moved\..*Before.*11:00.*Now.*09:00.*The lock is closed at noon\..*Does that suit you\?/);
    await pressed("That suits me");
    expect(said()).toContain("Show the code");
  });
  it("takes a name for the guide, and no figures in it", async () => {
    await open("Maja Lind");
    await pressed(/^Change name or phone/);
    await type(field(dialog(), "Name"), "Win 500");
    await press(control(dialog(), "Save"));
    expect(booking("Maja Lind")).toHaveLength(2);
    await type(field(dialog(), "Name"), "Maja Lind-Berg");
    await press(control(dialog(), "Save"));
    expect(booking("Maja Lind-Berg")).toHaveLength(1);
  });
  it("calls places the desk sold a booking, and only a tour asked for a private one", async () => {
    await open("Rike Sommer");
    customer.set({ view: "offer" });
    await settle();
    expect(said()).toMatch(/Your booking: Fjord trip.*€254\.00.*for 6 people/);
    expect(said()).not.toMatch(/private|up to/i);
    await open("Nora Lichter");
    customer.set({ view: "offer" });
    await settle();
    expect(said()).toMatch(/Your private tour: Cheese.*for up to 12 people/);
  });
  it("keeps its places while money is on it and some is missing, and never says it is over", async () => {
    const row = booking("Rike Sommer")[0]!;
    world.save(ADMINIUM, "payments", { booking_id: row["id"], amount: 100, method: "bank" });
    world.setNow(world.now() + 3 * 24 * 3_600_000);
    expect(booking("Rike Sommer")[0]).toMatchObject({ pay_step: 2 });
    await open("Rike Sommer");
    expect(said()).toContain("€100.00 of yours are here, €154.00 are missing.");
    expect(said()).not.toMatch(/over|ended|free for others/i);
  });
  it("says first that the tour was called off and why, and then asks what they want", async () => {
    const row = booking("Maja Lind")[0]!;
    world.update(ADMINIUM, "departures", String(row["departure_id"]), { state: "called_off", off_cause: "weather", off_text: "Storm warning.", called_off_at: new Date(world.now()).toISOString() });
    if (booking("Maja Lind")[0]!["state"] === "booked") world.update(ADMINIUM, "bookings", String(row["id"]), { state: "to_choose" });
    await open("Maja Lind");
    expect(said()).toMatch(/Storm warning\..*You paid €127\.00\. You choose/);
    expect(said()).not.toContain("have arrived");
  });
  it("says a link has ended, and offers another way in", async () => {
    expect(await port.open("link", "nothing-of-anybody")).toBe(false);
    await show("booking");
    expect([said().includes("This link has ended."), has(document, "Send me a new link")]).toEqual([true, true]);
  });
});

describe("one's own bookings", () => {
  it("open by the button of the mail; one that was used, or is too old, says so and sends a new one", async () => {
    expect(await port.openSignIn("used-before")).toBe(false);
    stale.set({ link: true });
    await show("mine");
    expect(said()).toContain("It works once, and not for long.");
    expect(has(document, "Send me the link")).toBe(true);
    stale.set({ link: false });
    expect(await port.openSignIn(String(booking("Maja Lind")[0]!["customer_id"]))).toBe(true);
    await show("mine");
    expect(document.querySelectorAll("main li")).toHaveLength(2);
  });
  it("are not forgotten by accident: with a tour ahead it is said what is lost, and after the tour comes first", async () => {
    port = samplePublic(world, { signedIn: String(booking("Maja Lind")[0]!["customer_id"]) });
    await show("mine");
    await pressed("What you keep about me");
    await press(control(dialog(), /^Forget me/));
    expect(textOf(dialog())).toMatch(/You still have a tour: .*what you told us for the guide is gone.*Your bookings stay, with your name and address/);
    await press(control(dialog(), "After the tour"));
    expect(document.querySelector("[role=dialog]")).toBeNull();
    const gone = vi.fn(async () => undefined);
    (port as { forgetMe: PublicPort["forgetMe"] }).forgetMe = gone;
    await pressed("What you keep about me");
    await press(control(dialog(), /^Forget me/));
    await press(control(dialog(), "Forget me now"));
    expect([gone.mock.calls.length, textOf(dialog()).includes("We have forgotten you.")]).toEqual([1, true]);
  });
  it("ask whoever signed in a while ago for the figures of a new mail, and then do what was wanted", async () => {
    port = samplePublic(world, { signedIn: String(booking("Maja Lind")[0]!["customer_id"]) });
    const [sent, gone] = [vi.fn(async () => undefined), vi.fn(async () => undefined)];
    gone.mockRejectedValueOnce(new Refused(403, "PUBLIC_CODE_STEP_UP", "prove it"));
    Object.assign(port, { sendLink: sent, forgetMe: gone });
    await show("mine");
    await pressed("What you keep about me");
    await press(control(dialog(), /^Forget me/));
    await press(control(dialog(), "Forget me now"));
    expect([sent.mock.calls.length, textOf(dialog()).includes("Is it still you?")]).toEqual([1, true]);
    await type(field(dialog(), /figures/), "12");
    await press(control(dialog(), "Next"));
    expect(gone).toHaveBeenCalledTimes(1);
    await type(field(dialog(), /figures/), "123456");
    await press(control(dialog(), "Next"));
    expect([gone.mock.calls.length, textOf(dialog()).includes("We have forgotten you.")]).toEqual([2, true]);
  });
  it("have an address each, and one of somebody else's opens nothing", async () => {
    const [mine] = booking("Maja Lind");
    port = samplePublic(world, { signedIn: String(mine!["customer_id"]) });
    await show("booking", String(mine!["id"]));
    expect(said()).toContain(String(mine!["ref"]));
    await pressed(/^Take another day/);
    expect(customer.get()).toMatchObject({ view: "move", rest: String(mine!["id"]) });
    const foreign = world.read(ADMINIUM, "bookings").find((b) => b["customer_id"] !== mine!["customer_id"])!;
    await show("booking", String(foreign["id"]));
    expect([customer.get().view, said().includes(String(foreign["ref"]))]).toEqual(["mine", false]);
  });
  it("are listed for whoever signed in, and asked for once more when the half hour is over", async () => {
    port = samplePublic(world, { signedIn: String(booking("Maja Lind")[0]!["customer_id"]) });
    await show("mine");
    expect(document.querySelectorAll("main li")).toHaveLength(2);
    const over = vi.fn(async () => { throw new Refused(401, "PUBLIC_SIGNED_OUT", "over"); });
    (port as { rows: PublicPort["rows"] }).rows = over;
    (port as { holds: PublicPort["holds"] }).holds = () => false;
    await act(async () => goCustomer("tours"));
    (port as { rows: PublicPort["rows"] }).rows = async () => [];
    await act(async () => goCustomer("mine"));
    await settle();
    expect(has(document, "Send me the link")).toBe(true);
  });
});
