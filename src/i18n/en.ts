/** The type of every key, from the English words. The words themselves come with the side that says them: `forGuests.ts`, `forStaff.ts`. */
import type calloff from "../../translations/calloff/en-US.json";
import type choose from "../../translations/choose/en-US.json";
import type figures from "../../translations/figures/en-US.json";
import type guest from "../../translations/guest/en-US.json";
import type guide from "../../translations/guide/en-US.json";
import type money from "../../translations/money/en-US.json";
import type office from "../../translations/office/en-US.json";
import type shared from "../../translations/shared/en-US.json";
import type supplier from "../../translations/supplier/en-US.json";

export type MessageKey = keyof typeof shared | keyof typeof guest | keyof typeof supplier | keyof typeof choose | keyof typeof office | keyof typeof guide | keyof typeof calloff | keyof typeof money | keyof typeof figures;
