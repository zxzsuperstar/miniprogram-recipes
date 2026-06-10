import type { Recipe } from "../types/recipe";

const RECIPES_KEY = "recipe-notebook:recipes";

export function getRecipes(): Recipe[] {
  const recipes = wx.getStorageSync(RECIPES_KEY) as Recipe[] | "";
  return Array.isArray(recipes) ? recipes : [];
}

export function getRecipeById(id: string): Recipe | undefined {
  return getRecipes().find((recipe) => recipe.id === id);
}

export function saveRecipe(recipe: Recipe): void {
  const recipes = getRecipes();
  const index = recipes.findIndex((item) => item.id === recipe.id);

  if (index >= 0) {
    recipes[index] = recipe;
  } else {
    recipes.unshift(recipe);
  }

  wx.setStorageSync(RECIPES_KEY, recipes);
}

export function deleteRecipe(id: string): void {
  const recipes = getRecipes().filter((recipe) => recipe.id !== id);
  wx.setStorageSync(RECIPES_KEY, recipes);
}

export function createRecipeId(): string {
  return `recipe-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}
