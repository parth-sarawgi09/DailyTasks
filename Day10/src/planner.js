function normalizeName(value) {
  if (typeof value !== "string" || !value.trim()) {
    throw new TypeError("ingredient name must be non-empty");
  }
  return value.trim().toLowerCase();
}

const SUBSTITUTIONS = {
  "butter": { name: "olive oil", ratio: 0.75, allergens: [] },
  "milk": { name: "oat milk", ratio: 1, allergens: ["gluten"] },
  "peanut butter": { name: "sunflower seed butter", ratio: 1, allergens: ["seeds"] },
};

function suggestSubstitution(ingredient, dietaryTags = []) {
  if (!ingredient || typeof ingredient.quantity !== "number" || ingredient.quantity <= 0) {
    throw new TypeError("ingredient quantity must be a positive number");
  }

  const originalName = normalizeName(ingredient.name);
  const rule = SUBSTITUTIONS[originalName];
  if (!rule) return null;

  const normalizedTags = new Set(dietaryTags.map((tag) => tag.toLowerCase()));
  for (const allergen of rule.allergens) {
    if (normalizedTags.has(allergen)) return null;
  }

  return {
    substituteName: rule.name,
    quantity: Number((ingredient.quantity * rule.ratio).toFixed(3)),
    unit: ingredient.unit,
  };
}

function buildGroceryList(ingredients) {
  if (!Array.isArray(ingredients)) {
    throw new TypeError("ingredients must be an array");
  }

  const grouped = new Map();
  for (const ingredient of ingredients) {
    const name = normalizeName(ingredient.name);
    if (typeof ingredient.quantity !== "number" || ingredient.quantity <= 0) {
      throw new TypeError("ingredient quantity must be a positive number");
    }
    if (typeof ingredient.unit !== "string" || !ingredient.unit.trim()) {
      throw new TypeError("ingredient unit must be non-empty");
    }

    const unit = ingredient.unit.trim().toLowerCase();
    const key = `${name}\u001f${unit}`;
    const existing = grouped.get(key);
    grouped.set(key, {
      name,
      quantity: existing ? existing.quantity + ingredient.quantity : ingredient.quantity,
      unit,
    });
  }

  return Array.from(grouped.values()).sort((a, b) =>
    `${a.name}:${a.unit}`.localeCompare(`${b.name}:${b.unit}`),
  );
}

module.exports = { suggestSubstitution, buildGroceryList };
