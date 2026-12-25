/** The first day of a small company: from an empty Adminium to a tour with five guests, and what it earned. */
import { describe, expect, it } from "vitest";

import { peopleOf, why, type Somebody } from "./people.ts";

describe.skipIf(why !== null)("the first day", () => {
  const { co, staff, guest, later } = peopleOf("guest", { bare: true });
  const on = {} as Record<"owner" | "guest" | "desk" | "guide" | "money", Somebody>;
  let letters = "";

  it("the owner takes the first steps, and the tour is on sale", async () => {
    const owner = (on.owner = await staff("owner"));
    await owner.reads("No tours yet.");
    await owner.press("Begin with the first steps");
    await owner.reads("0 of 4 done");
    await owner.fill("Name of the company", "Lotsenweg Touren");
    await owner.fill("Street", "Quay 1");
    await owner.fill("Town", "24103 Kiel");
    await owner.pick("Country", "Germany");
    await owner.fill("Tax number", "DE999999999");
    await owner.fill("Mail for guests", "hallo@day-guests.dev");
    await owner.press("Save and go on");
    await owner.reads("1 of 4 done");
    await owner.press(/^A walk/);
    await owner.fill("Name", "Harbour walk");
    await owner.fill(/^Price for an adult/, "19");
    await owner.fill(/^Tax in this price/, "19");
    await owner.fill("Where do you meet?", "At the clock");
    await owner.press("Save and go on");
    await owner.reads("Harbour walk, €19.00");
    await owner.press("Fri");
    await owner.fill("Time of departure", "12:00");
    await owner.press("Save and go on");
    await owner.reads("Fri 12:00");
    await owner.press(/^Later/);
    await owner.press("Go on without it");
    await owner.reads("Your first tour is on sale.");
  });

  it("a guide is added and is given the tour", async () => {
    const { owner } = on;
    await owner.goes("guides");
    await owner.press("Add a guide");
    await owner.fill("Name", "Jule Harms");
    await owner.fill("Mail", "jule@day-guests.dev");
    await owner.fill("Pay: a tour", "60");
    await owner.page.getByRole("combobox", { name: "Sign-in" }).selectOption({ label: "guide person" });
    await owner.main.getByRole("button", { name: "Add a guide" }).last().click();
    await owner.reads("€60.00 a tour");
    await owner.goes("");
    await owner.reads("No guide");
    await owner.press("Hand over");
    await owner.press("Take Jule");
    await owner.reads("Jule · 0 of 20");
  });

  it("a stranger books two places and pays", async () => {
    // What only whoever looks after Adminium can switch on.
    for (const [method, path, body] of [
      ["put", "public-api", { enabled: true }],
      ["put", "privacy/notice", { businessName: "Lotsenweg Touren", noticeUrl: "https://example.com/privacy" }],
      ["post", "payments/apps/switch", { connectionId: co.connection(), appKey: "tours", enabled: true }],
      ["put", "payments/rehearsal", { on: true }],
    ] as const) expect((await co.root[method](`/api/v1/${path}`, body)).status, path).toBe(200);
    const lena = (on.guest = await guest("lena", true));
    await lena.reads("from €19.00");
    await lena.press(/^Fri 11 Jun/);
    await lena.press(/^12:00/);
    await lena.press("Choose who comes");
    await lena.press("One more: Adult");
    await lena.press("One more: Adult");
    await lena.press(/^Go on/);
    await lena.fill("Name", "Lena Krause");
    await lena.fill("Mail", "lena@day-guests.dev");
    await lena.press("Book and pay €38.00");
    await lena.press(/^Pay with the demo service/);
    await lena.press("Pay: the card succeeds");
    await lena.reads("You're booked.");
    const said = await lena.text();
    expect(said).toContain("Harbour walk, Fri 11 Jun");
    letters = /TO-([A-Z0-9]{4})/.exec(said)![1]!;
    // Paid on the service that is only rehearsed: Adminium sends its mails to whoever rehearses, and marks them.
    const mail = await co.until(async () => (await co.mails()).find((m) => m.text.includes(`TO-${letters}`)), "the mail with the code", 200_000, 1_000);
    expect(mail.subject).toContain("[TEST]");
    expect(mail.text).toContain("Hello Lena Krause");
  });

  it("the desk sells three places at the till", async () => {
    const desk = (on.desk = await staff("desk"));
    await desk.reads("Jule · 2 of 20").catch(() => desk.reads("2 of 20"));
    await desk.press("New booking");
    for (let n = 0; n < 3; n += 1) await desk.press("One more: Adult");
    await desk.fill("Name", "Hanne Voss");
    await desk.press("At the till");
    await desk.fill("Receipt number", "K-1001");
    await desk.reads("Total €57.00");
    await desk.press("Book 3 places");
    await desk.reads("Booked for Hanne Voss, 3 places.");
    await desk.reads("15 free");
  });

  it("the guide has both on the phone, ticks one and types the letters of the other", async () => {
    const guide = (on.guide = await staff("guide", true));
    await guide.reads("5 people, 2 parties, English");
    await guide.press("Guest list");
    await guide.reads("0 of 5");
    await guide.press("Hanne Voss: all here");
    await guide.reads("3 of 5");
    await guide.press("Scan");
    await guide.press("Type it");
    await guide.fill("Four letters", letters);
    await guide.press(/^Lena Krause/);
    await guide.main.getByRole("group", { name: "How many are here?" }).getByRole("button", { name: "2" }).click();
    await guide.reads("5 of 5");
    await co.until(async () => (Number((await co.row("departures", 1))["came"]) === 5 ? true : undefined), "both ticks on the server", 30_000, 300);
  });

  it("a day after the end it is closed, and the figures add up", async () => {
    await later(30, "owner", "desk", "guide");
    await co.until(async () => ((await co.row("departures", 1))["settled_at"] == null ? undefined : true), "the tour to be closed", 300_000, 2_000);
    const money = (on.money = await staff("money"));
    await money.goes("profit");
    await money.reads("€35.00 real, 1 tour");
    await money.press(/Harbour walk/);
    await money.reads(/Sales.{0,20}€95\.00.*Guide.{0,30}−€60\.00.*What is left.{0,10}€35\.00/);
    await money.press("Spreadsheet");
    const [file] = await Promise.all([money.page.waitForEvent("download", { timeout: 90_000 }), money.press("Save the file")]);
    expect(file.suggestedFilename()).toMatch(/\.xlsx$/);
    await money.goes("payments");
    await money.reads("What came in €95.00");
    await money.reads("At the till, K-1001");
  });
});
