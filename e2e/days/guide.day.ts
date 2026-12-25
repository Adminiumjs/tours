/** A guide at the quay, where the signal goes: what is ticked and written there waits on the phone and is sent once it is back. */
import { describe, expect, it } from "vitest";

import { peopleOf, why, type Somebody } from "./people.ts";

describe.skipIf(why !== null)("a tour without a signal", () => {
  const { co, staff } = peopleOf("guide");
  let guide: Somebody;
  let tour: Awaited<ReturnType<typeof co.departure>>;
  const book = (buyer_name: string, adults: number) => co.booked(tour, { adults, more: { buyer_name } });
  const came = async () => Number((await co.row("departures", tour["id"]))["came"]);

  it("the list is on the phone before the quay", async () => {
    tour = await co.departure(4, { guide_id: co.at.jule["id"] });
    await book("Paula Kern", 3);
    await book("Ben Roth", 2);
    await book("Olga Holt", 1);
    guide = await staff("guide", true);
    await guide.reads("6 people, 3 parties, English");
    await guide.reads("Ready without a signal");
    await guide.press("Guest list");
    await guide.reads("0 of 6");
  });

  it("the line is cut: two parties are ticked and a note is written", async () => {
    await guide.page.context().setOffline(true);
    await guide.press("Paula Kern: all here");
    await guide.reads("No signal. List from");
    await guide.press("Ben Roth: all here");
    await guide.press("Ben Roth is here. Take the tick back");
    await guide.press("Ben Roth: all here");
    await guide.press("Write a note");
    await guide.fill("Your note", "One guest forgot a jacket.");
    await guide.press("Save");
    await guide.reads("5 of 6");
    await guide.reads("waits on this phone");
    // Meanwhile, on the shore: nothing has arrived, and the desk sells one more.
    expect(await came()).toBe(0);
    await book("Lou Winter", 1);
  });

  it("the signal is back: all of it is sent once, and who came late is on the list", async () => {
    await guide.page.context().setOffline(false);
    await guide.reads("The signal is back.", 60_000);
    await guide.reads("5 of 7");
    await guide.reads("Lou Winter, booked just now.");
    await expect.poll(came, { timeout: 30_000 }).toBe(5);
    expect((await co.rows("departure_notes")).map((n) => n["text"])).toEqual(["One guest forgot a jacket."]);
    await guide.press("Lou Winter: all here");
    await guide.press("Olga Holt: all here");
    await guide.reads("7 of 7");
    await expect.poll(came, { timeout: 30_000 }).toBe(7);
  });

  it("the office reads the note", async () => {
    const office = await staff("office");
    await office.goes(`departures/${String(tour["id"])}`);
    await office.reads("One guest forgot a jacket.");
  });
});
