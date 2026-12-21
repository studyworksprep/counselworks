import { emoryMiami } from "./emory-miami";
import { florida } from "./florida";
import type { OfficialSource } from "./types";

export const campuses = new Map([
  [139658, { name: "Emory University", domain: "emory.edu" }],
  [135726, { name: "University of Miami", domain: "miami.edu" }],
  [134130, { name: "University of Florida", domain: "ufl.edu" }],
  [134097, { name: "Florida State University", domain: "fsu.edu" }],
]);

export const officialSources: readonly OfficialSource[] = [...emoryMiami, ...florida];
