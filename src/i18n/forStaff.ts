/** The English words of everybody who works here. */
import calloff from "../../translations/calloff/en-US.json" with { type: "json" };
import figures from "../../translations/figures/en-US.json" with { type: "json" };
import guide from "../../translations/guide/en-US.json" with { type: "json" };
import money from "../../translations/money/en-US.json" with { type: "json" };
import office from "../../translations/office/en-US.json" with { type: "json" };
import { addEnglish } from "./index.tsx";

for (const words of [office, guide, calloff, money, figures]) addEnglish(words);
