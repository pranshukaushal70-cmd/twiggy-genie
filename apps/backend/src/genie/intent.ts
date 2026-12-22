const counts: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const countPattern = "one|two|three|four|five|six|[1-9][0-9]?";

export function simpleIntent(text: string) {
  const normalized = text.trim().toLowerCase().replace(/[.!?]+$/, "").trim();
  if (/^(?:show me |find me |i want |i'd like )?(?:something|anything)(?: (?:nice|good|tasty|delicious))?(?: please)?$/.test(normalized)) {
    return { kind: "ambiguous" } as const;
  }
  if (new RegExp("^(?:please )?(?:make|set|change) (?:it|that|them)(?: to)? (?:" + countPattern + ")(?: please)?$").test(normalized)) {
    return { kind: "quantity-reference" } as const;
  }
  const match = new RegExp("^(?:please )?(?:(?:order|get me|i(?:'d like| want)) )?([a-z][a-z -]{2,50}) for (" + countPattern + ")(?: people| persons)?(?: please)?$").exec(normalized);
  const dish = match?.[1]?.trim();
  if (match && dish && !/\b(?:something|anything|whatever|it|them|and|or|with|without|under|over|within|from|show|find|recommend|no|not|less|more|allergic)\b/.test(dish)) {
    const word = match[2]!;
    return { kind: "named-quantity", dish, quantity: counts[word] ?? Number(word) } as const;
  }
  const meal = /^(?:please )?(?:get me|order|i'd like|i want) (?:a )?(?:(light) )?(veg(?:etarian)?|jain|eggetarian) (?:meal|lunch|dinner|breakfast)(?: please)?$/.exec(normalized);
  if (meal) return { kind: "delegated-meal", light: Boolean(meal[1]), quantity: 1 } as const;
  const named = /^(?:(?:i want|i'd like|order|get me) )?([a-z][a-z -]{2,50})(?: please)$/.exec(normalized)
    ?? /^(?:i want|i'd like|order|get me) ([a-z][a-z -]{2,50})$/.exec(normalized);
  const name = named?.[1]?.trim();
  if (name && !/\b(?:without|no|avoid|or|allergic|free|instead|not)\b/.test(name)) return { kind: "named-request", dish: name } as const;
  return { kind: "model" } as const;
}
