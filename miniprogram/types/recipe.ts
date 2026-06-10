export type RecipeCategory = "家常菜" | "汤" | "主食" | "甜品" | "快手菜" | "其他";

export interface Ingredient {
  name: string;
  amount: string;
}

export interface Recipe {
  id: string;
  name: string;
  category: RecipeCategory;
  image: string;
  ingredients: Ingredient[];
  steps: string[];
  tags: string[];
  rating: number;
  notes: string;
  lastCookedAt: string;
  createdAt: string;
  updatedAt: string;
}
