import { getAccount } from "./accounts.ts";
import type { Account } from "./accounts.ts";
import type { CatalogQuery } from "./contracts.ts";
import type { Database } from "./db.ts";
import { ApiError } from "./errors.ts";
import { allergenConflict, declaredAllergens, estimateDelivery, isRestaurantOpen, meetsDiet } from "./food-policy.ts";
import type { Dish, Restaurant } from "./generated/prisma/client.ts";

export type Clock = () => Date;

function contains(text: string, query: string | undefined) {
  return !query || text.toLowerCase().includes(query.toLowerCase());
}

function dishCard(dish: Dish, restaurant: Restaurant, account: Account, available: boolean) {
  const { id, restaurantId, name, vegType, jainFriendly, spiceLevel, allergens, pricePaise, rating } = dish;
  return {
    id, restaurantId, name, vegType, jainFriendly, spiceLevel, allergens: declaredAllergens(allergens), pricePaise, rating, available,
    delivery: estimateDelivery(restaurant, account, dish.prepMinutes),
  };
}

function restaurantCard(restaurant: Restaurant, now: Date) {
  const { id, name, city, cuisine, rating, priceBand, openHours } = restaurant;
  return { id, name, city, cuisine, rating, priceBand, openHours, isOpen: isRestaurantOpen(restaurant, now) };
}

function matchedDishes(
  restaurant: Restaurant & { dishes: Dish[] }, account: Account, query: CatalogQuery,
  term: string | undefined, minRating: number | undefined, available: boolean,
) {
  const allergens = [...account.allergens, ...(query.allergens ?? [])];
  return restaurant.dishes.filter((dish) => (
    contains(dish.name, term) && contains(dish.name, query.dishQuery) &&
    Number.isSafeInteger(dish.pricePaise) && dish.pricePaise > 0 &&
    dish.rating >= (minRating ?? 0) && dish.pricePaise >= (query.minPricePaise ?? 0) &&
    dish.pricePaise <= Math.min(query.maxPricePaise ?? Infinity, account.budgetPaise ?? Infinity) &&
    dish.spiceLevel >= (query.minSpice ?? 0) && dish.spiceLevel <= (query.maxSpice ?? 5) &&
    meetsDiet(dish, account.diet) && (!query.diet || meetsDiet(dish, query.diet)) && !allergenConflict(dish, allergens)
  )).map((dish) => dishCard(dish, restaurant, account, available)).filter((dish) => dish.delivery.etaMinutes <= (query.maxEtaMinutes ?? Infinity));
}

function page<T>(items: T[], { offset, limit }: CatalogQuery) {
  return { items: items.slice(offset, offset + limit), total: items.length, offset, limit };
}

export function createCatalog(db: Database, clock: Clock) {
  async function catalogInCity(account: Account, query: CatalogQuery) {
    return db.restaurant.findMany({
      where: { city: query.city ?? account.city }, include: { dishes: { orderBy: [{ rating: "desc" }, { id: "asc" }] } },
      orderBy: [{ rating: "desc" }, { id: "asc" }],
    });
  }

  return {
    async restaurants(userId: string, query: CatalogQuery, searchDishNames = false) {
      const account = await getAccount(db, userId);
      const now = clock();
      const restaurants = await catalogInCity(account, query);
      const matches = restaurants.flatMap((restaurant) => {
        const card = restaurantCard(restaurant, now);
        const restaurantMatches = contains(`${restaurant.name} ${restaurant.cuisine}`, query.query);
        if ((query.openOnly && !card.isOpen) || !contains(restaurant.cuisine, query.cuisine) ||
          (!restaurantMatches && !searchDishNames) || restaurant.rating < (query.minRating ?? 0)) return [];
        const dishes = matchedDishes(restaurant, account, query, restaurantMatches ? undefined : query.query, undefined, card.isOpen);
        return dishes.length ? [{ ...card, matchingDishCount: dishes.length, featuredDishes: dishes.slice(0, 3) }] : [];
      });
      return page(matches, query);
    },
    async menu(userId: string, id: string, query: CatalogQuery, allowOtherCities = false) {
      const account = await getAccount(db, userId);
      const restaurant = await db.restaurant.findUnique({
        where: { id, city: query.city ?? (allowOtherCities ? undefined : account.city) },
        include: { dishes: { orderBy: [{ rating: "desc" }, { id: "asc" }] } },
      });
      if (!restaurant) throw new ApiError(404, "RESTAURANT_NOT_FOUND", "Restaurant not found in the selected city.");
      const card = restaurantCard(restaurant, clock());
      const matches = (query.openOnly && !card.isOpen) || !contains(card.cuisine, query.cuisine)
        ? [] : matchedDishes(restaurant, account, query, query.query, query.minRating, card.isOpen);
      return { restaurant: card, ...page(matches, query) };
    },
    async dishes(userId: string, query: CatalogQuery) {
      const account = await getAccount(db, userId);
      const now = clock();
      const restaurants = await catalogInCity(account, query);
      const matches = restaurants.flatMap((restaurant) => {
        const card = restaurantCard(restaurant, now);
        if ((query.openOnly && !card.isOpen) || !contains(card.cuisine, query.cuisine)) return [];
        return matchedDishes(restaurant, account, query, query.query, query.minRating, card.isOpen)
          .map((dish) => ({ ...dish, restaurant: card }));
      }).sort((a, b) => b.rating - a.rating || a.id.localeCompare(b.id));
      return page(matches, query);
    },
  };
}
