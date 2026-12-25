/** A storm: the office calls a boat off, and its three parties each choose something else from the mail they got. */
import { describe, expect, it } from "vitest";

import { peopleOf, why, type Somebody } from "./people.ts";

describe.skipIf(why !== null)("a boat is called off", () => {
  const { co, staff, guest } = peopleOf("calloff", { online: true, addOns: ["offers"] });
  const PARTIES = ["Anna Weber", "Bo Lind", "Carla Ruiz"] as const;
  const on: Record<string, Somebody> = {};
  const parties: Awaited<ReturnType<typeof co.guestBooked>>[] = [];
  const stateOf = async (n: number) => String((await co.row("bookings", parties[n]!.id))["state"]);
  const reaches = (n: number, state: string) => co.until(async () => ((await stateOf(n)) === state ? true : undefined), `${PARTIES[n]!} to be "${state}"`, 120_000, 1_000);
  /** The page the button of this mail opens. */
  const linkIn = async (n: number, subject: RegExp) => {
    const mail = await co.until(async () => (await co.mails(parties[n]!.email)).find((m) => subject.test(m.subject)), `the mail to ${PARTIES[n]!}`, 200_000, 1_000);
    return /\/customer\/(\S+#\S+)/.exec(mail.text)![1]!;
  };

  it("the office sees who is told and what could go back, and calls it off", async () => {
    await staff("owner");
    await co.until(async () => ((await co.rows("settings"))[0]!["voucher_as"] === null ? undefined : true), "the name to be handed over", 30_000, 500);
    const boat = await co.departure(26, { guide_id: co.at.jule["id"] });
    await co.departure(98);
    for (const buyer_name of PARTIES) parties.push(await co.guestBooked(boat, { adults: 2, more: { buyer_name } }));
    const office = (on["office"] = await staff("office"));
    await office.reads("One tour, 6 guests");
    await office.press("Call off …");
    await office.main.getByText("6 guests, 3 parties").click();
    await office.press("Weather");
    await office.reads("3 parties choose: another day, a voucher or their money");
    await office.reads("€228.00 could go back.");
    await office.reads("Jule Harms is told by mail.");
    await office.press("Call off this tour");
    await office.reads("Called off by you");
  });

  it("one takes another day", async () => {
    const anna = (on["anna"] = await guest("anna"));
    await anna.goes(await linkIn(0, /^Called off/));
    await anna.press("Choose now");
    await anna.reads("The weather is too bad for this tour.");
    await anna.press(/^Another day/);
    await anna.press(/^Tue 15 Jun, 11:4\d/);
    await anna.reads("Not yours yet.");
    await anna.press("Take this day");
    await anna.reads("Moved to Tue 15 Jun");
    expect(await stateOf(0)).toBe("booked");
    // Read again, as a phone does that let the page go: it is still theirs.
    await anna.press("See my booking");
    await anna.reads("Tue 15 Jun");
    await anna.page.reload();
    await anna.reads("Tue 15 Jun");
  });

  it("one takes a voucher, and it comes by mail", async () => {
    const bo = (on["bo"] = await guest("bo"));
    await bo.goes(await linkIn(1, /^Called off/));
    await bo.press("Choose now");
    await bo.press(/^A voucher for €76\.00/);
    await bo.press("Send me the voucher");
    await bo.reads("You chose a voucher for €76.00.");
    await reaches(1, "voucher");
    const mail = await co.until(async () => (await co.mails(parties[1]!.email)).find((m) => /GC-/.test(m.text)), "the voucher", 200_000, 1_000);
    expect(mail.text).toContain("€76.00");
    // The add-on that sends it has the company's name from the settings here, since the owner was in.
    expect(mail.text).toContain(String((await co.rows("settings"))[0]!["name"]));
  });

  it("one wants the money back, and the office sends it once", async () => {
    const carla = (on["carla"] = await guest("carla"));
    await carla.goes(await linkIn(2, /^Called off/));
    await carla.press("Choose now");
    await carla.press(/^My money back: €76\.00/);
    await carla.press("Send my money back");
    await carla.reads("Your money is on its way");
    await reaches(2, "money_back");
    const office = on["office"]!;
    await office.goes(`call-off/${String((await co.row("bookings", parties[2]!.id))["departure_id"])}`);
    for (const words of ["One party took another day", "One party took a voucher", "One party chose the money back", "Still to send €76.00"]) await office.reads(words);
    await office.press("Money is sent: Carla Ruiz");
    await expect.poll(async () => (await co.rows("refunds")).map((r) => Number(r["amount"])), { timeout: 20_000 }).toEqual([76]);
    await expect.poll(async () => (await office.text()).includes("Still to send"), { timeout: 20_000 }).toBe(false);
  });
});
