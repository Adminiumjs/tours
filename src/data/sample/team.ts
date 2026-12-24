/** Who works in the made-up company: people Adminium makes with the sample, each with a role of the app. */
import { DESK, GUIDE, MONEY, OFFICE, OWNER } from "../../manifest/role-keys.ts";

const person = (key: string, name: string, role: string) => ({ key, name, email: `${name.toLowerCase().replaceAll(" ", ".")}@example.com`, role });
export const TEAM = [
  person("ina", "Ina Petersen", OWNER),
  person("ole", "Ole Brandt", OFFICE),
  person("frauke", "Frauke Lorenzen", MONEY),
  person("mats", "Mats Clausen", DESK),
  person("jule", "Jule Harms", GUIDE),
  person("tarek", "Tarek Nasser", GUIDE),
  person("birte", "Birte Voss", GUIDE),
  person("sven", "Sven Ahrens", GUIDE),
];
export type StaffKey = "ina" | "ole" | "frauke" | "mats" | "jule" | "tarek" | "birte" | "sven";
