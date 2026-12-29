/** What a payment was for. No imports, so the browser and the server share it. */

export const CATEGORIES = [
  { id: "food", label: "Food", words: "food lunch dinner breakfast rice beans snack snacks drinks suya shawarma pizza groceries market chow meal restaurant jollof" },
  { id: "transport", label: "Transport", words: "transport fare uber bolt taxi cab bus keke okada ride fuel petrol diesel parking flight ticket" },
  { id: "rent", label: "Rent", words: "rent house hostel landlord caution agent apartment" },
  { id: "bills", label: "Bills", words: "bill bills light electricity water data airtime internet wifi subscription netflix dstv gas" },
  { id: "shopping", label: "Shopping", words: "shopping clothes shoes bag shirt dress jersey phone charger wig hair makeup" },
  { id: "family", label: "Family", words: "family mum mom dad parents brother sister upkeep allowance" },
  { id: "school", label: "School", words: "school fees tuition books textbook course class exam handout project" },
  { id: "health", label: "Health", words: "health hospital clinic drugs medicine pharmacy doctor dentist meds" },
  { id: "business", label: "Business", words: "business supplies stock invoice salary wages shop delivery client" },
  { id: "other", label: "Other", words: "" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

export const isCategory = (value: unknown): value is CategoryId => CATEGORIES.some((c) => c.id === value);

/** How much can be typed to say what "Other" was. */
export const MAX_DETAIL = 30;

/** A limit on everything spent in the month, kept beside the category limits. Not a category to pick. */
export const OVERALL = "all";

export const categoryLabel = (id: string) => (id === OVERALL ? "All spending" : (CATEGORIES.find((c) => c.id === id)?.label ?? "Not sorted"));

/** A guess from the words of a note, such as "lunch" meaning Food. Nothing is sent anywhere. */
export function categoryFromNote(note: string): CategoryId | null {
  const said = new Set(note.toLowerCase().match(/[a-z]+/g) ?? []);
  return CATEGORIES.find((c) => c.words.split(" ").some((w) => w && said.has(w)))?.id ?? null;
}
