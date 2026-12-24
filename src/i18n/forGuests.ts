/** The English words of the guests' and the suppliers' pages: nothing of the office is sent to them. */
import guest from "../../translations/guest/en-US.json" with { type: "json" };
import supplier from "../../translations/supplier/en-US.json" with { type: "json" };
import { addEnglish } from "./index.tsx";

addEnglish(guest);
addEnglish(supplier);
