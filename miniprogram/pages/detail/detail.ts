import type { Recipe } from "../../types/recipe";
import { deleteRecipe, getRecipeById } from "../../utils/storage";

Page({
  data: {
    recipe: null as Recipe | null
  },

  onLoad(options: Record<string, string | undefined>) {
    this.loadRecipe(options.id || "");
  },

  onShow() {
    const recipe = this.data.recipe;
    if (recipe) {
      this.loadRecipe(recipe.id);
    }
  },

  loadRecipe(id: string) {
    const recipe = getRecipeById(id);
    if (!recipe) {
      wx.showToast({ title: "菜谱不存在", icon: "none" });
      return;
    }
    this.setData({ recipe });
  },

  goEdit() {
    const recipe = this.data.recipe;
    if (recipe) {
      wx.navigateTo({ url: `/pages/edit/edit?id=${recipe.id}` });
    }
  },

  copyIngredients() {
    const recipe = this.data.recipe;
    if (!recipe) {
      return;
    }

    const text = recipe.ingredients.map((ingredient) => `${ingredient.name} ${ingredient.amount}`.trim()).join("\n");
    wx.setClipboardData({ data: text });
  },

  confirmDelete() {
    const recipe = this.data.recipe;
    if (!recipe) {
      return;
    }

    wx.showModal({
      title: "删除菜谱？",
      content: "删除后本地记录会被移除。",
      confirmColor: "#d3542f",
      success: (res) => {
        if (res.confirm) {
          deleteRecipe(recipe.id);
          wx.navigateBack();
        }
      }
    });
  }
});
