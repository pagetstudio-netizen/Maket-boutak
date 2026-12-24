const leadingCategoryNames = ['Audio', 'Jeux vidéo', 'Mode homme', 'Mobiles & gadgets'];
const trailingCategoryNames = ['Immobilier', 'Produits digitaux'];

export function orderHomeCategories(categories) {
  const categoryByName = new Map(categories.map((category) => [category.name, category]));
  const prioritizedNames = new Set([...leadingCategoryNames, ...trailingCategoryNames]);

  return [
    ...leadingCategoryNames.map((name) => categoryByName.get(name)).filter(Boolean),
    ...categories.filter((category) => !prioritizedNames.has(category.name)),
    ...trailingCategoryNames.map((name) => categoryByName.get(name)).filter(Boolean),
  ];
}
