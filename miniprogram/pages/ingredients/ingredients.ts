import type { Recipe } from "../../types/recipe";
import { getRecipes } from "../../utils/storage";

interface IngredientIndexItem {
  name: string;
  recipes: Array<Pick<Recipe, "id" | "name">>;
}

Page({
  data: {
    keyword: "",
    allItems: [] as IngredientIndexItem[],
    items: [] as IngredientIndexItem[]
  },

  onShow() {
    const allItems = this.buildIngredientIndex(getRecipes());
    this.setData({ allItems });
    this.applyFilter();
  },

  onSearchInput(event: WechatMiniprogram.Input) {
    this.setData({ keyword: event.detail.value });
    this.applyFilter();
  },

  buildIngredientIndex(recipes: Recipe[]): IngredientIndexItem[] {
    const map = new Map<string, IngredientIndexItem>();

    recipes.forEach((recipe) => {
      recipe.ingredients.forEach((ingredient) => {
        const name = ingredient.name.trim();
        if (!name) {
          return;
        }

        const current = map.get(name) || { name, recipes: [] };
        if (!current.recipes.some((item) => item.id === recipe.id)) {
          current.recipes.push({ id: recipe.id, name: recipe.name });
        }
        map.set(name, current);
      });
    });

    return Array.from(map.values()).sort((a, b) => b.recipes.length - a.recipes.length);
  },

  applyFilter() {
    const keyword = this.data.keyword.trim().toLowerCase();
    const items = keyword
      ? this.data.allItems.filter((item) => item.name.toLowerCase().includes(keyword))
      : this.data.allItems;

    this.setData({ items });
  },

  goDetail(event: WechatMiniprogram.TouchEvent) {
    const id = String(event.currentTarget.dataset.id);
    wx.navigateTo({ url: `/pages/detail/detail?id=${id}` });
  }
});
