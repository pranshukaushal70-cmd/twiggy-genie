import { z } from "zod";

export const cities = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"] as const;
export const citySchema = z.enum(cities);
export const dietSchema = z.enum(["veg", "jain", "eggetarian", "nonveg"]);
export const dishDietSchema = z.enum(["veg", "egg", "nonveg"]);
export const datasetAllergenSchema = z.enum(["dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"]);
export const openingHoursSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d-(?:[01]\d|2[0-3]):[0-5]\d$/);
