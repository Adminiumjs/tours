/** The desk sells: by phone with a link to pay, which is then paid at the counter, and to somebody who just walked in. */
import { describe, expect, it } from "vitest";

import { peopleOf, why, type Somebody } from "./people.ts";

describe.skipIf(why !== null)("a day at the desk", () => {
  const { co, staff, guest } = peopleOf("desk-money", { online: true });
  const on = {} as Record<"desk" | "paula", Somebody>;

  it("holds three places for somebody on the phone and sends the link to pay", async () => {
    await co.departure(4, { guide_id: co.at.jule["id"] });
    const desk = (on.desk = await staff("desk"));
    await desk.press("New booking");
    await desk.reads("12 free");
    for (const kind of ["Adult", "Adult", "Child"]) await desk.press(`One more: ${kind}`);
    await desk.fill("Name", "Paula Kern");
    await desk.fill("Mail", "paula@day-guests.dev");
    await desk.reads("Total €95.00");
    // What is said on the phone before anybody pays stands on the page.
    await desk.reads("If they cancel now, nothing comes back.");
    await desk.press("Send the pay link");
    await desk.reads("Sent to p…@day-guests.dev.");
    await desk.reads("9 free");
  });

  it("the guest opens the link and sees what is held for them", async () => {
    const mail = await co.until(async () => (await co.mails("paula@day-guests.dev"))[0], "the mail with the link", 200_000, 1_000);
    const paula = (on.paula = await guest("paula"));
    await paula.goes(/\/customer\/(\S+#\S+)/.exec(mail.text)![1]!);
    await paula.reads("€95.00 for 3 people");
    // Nothing is lost when the phone reads the page again.
    await paula.page.reload();
    await paula.reads("€95.00 for 3 people");
  });

  it("they pay at the counter instead, and their page knows", async () => {
    const { desk, paula } = on;
    await desk.press("See the booking");
    await desk.reads("€95.00 is still open.");
    await desk.press("Paid at the till");
    await desk.fill("Number of the receipt", "K-1002");
    await desk.press("Take €95.00 as paid");
    await desk.reads("€95.00 paid");
    await desk.reads("Booked and paid");
    await paula.page.reload();
    await paula.reads("Booked");
    await paula.reads("Your €95.00 have arrived.");
    await paula.press(/^See /);
    await paula.reads("2 × Adult, 1 × Child, €95.00 paid");
  });

  it("two walk in without a mail address and pay at the till", async () => {
    const { desk } = on;
    await desk.press("New booking");
    for (let n = 0; n < 2; n += 1) await desk.press("One more: Adult");
    await desk.press("At the till");
    await desk.fill("Receipt number", "K-1003");
    await desk.reads("Total €76.00");
    await desk.press("Book 2 places");
    await desk.reads("Booked, 2 places.");
    await desk.reads("7 free");
    const paid = (await co.rows("payments")).map((p) => [Number(p["amount"]), p["method"], p["till_receipt"]]);
    expect(paid.sort()).toEqual([[76, "till", "K-1003"], [95, "till", "K-1002"]]);
  });
});
