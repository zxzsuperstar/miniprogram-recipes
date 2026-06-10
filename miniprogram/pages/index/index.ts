import type { Recipe } from "../../types/recipe";
import { getRecipes } from "../../utils/storage";
import { autoSyncFromServer } from "../../utils/sync";

const CATEGORY_ALL = "全部";
const CATEGORIES = [CATEGORY_ALL, "家常菜", "汤", "主食", "甜品", "快手菜", "其他"];

Page({
  data: {
    recipes: [] as Recipe[],
    filteredRecipes: [] as Recipe[],
    randomRecipe: null as Recipe | null,
    keyword: "",
    selectedCategory: CATEGORY_ALL,
    categories: CATEGORIES
  },

  onShow() {
    this.reloadRecipes();
  },

  async onPullDownRefresh() {
    try {
      const result = await autoSyncFromServer();
      this.reloadRecipes();
      wx.showToast({
        title: result.downloaded ? `同步 ${result.downloaded} 道菜` : "已是最新",
        icon: "none"
      });
    } catch (error) {
      wx.showModal({
        title: "同步失败",
        content: error instanceof Error ? error.message : "同步失败",
        showCancel: false
      });
    } finally {
      wx.stopPullDownRefresh();
    }
  },

  reloadRecipes() {
    const recipes = getRecipes();
    this.setData({
      recipes,
      randomRecipe: recipes.length ? recipes[Math.floor(Math.random() * recipes.length)] : null
    });
    this.applyFilters();
  },

  onSearchInput(event: WechatMiniprogram.Input) {
    this.setData({ keyword: event.detail.value });
    this.applyFilters();
  },

  selectCategory(event: WechatMiniprogram.TouchEvent) {
    const selectedCategory = String(event.currentTarget.dataset.category);
    this.setData({ selectedCategory });
    this.applyFilters();
  },

  applyFilters() {
    const keyword = this.data.keyword.trim().toLowerCase();
    const selectedCategory = this.data.selectedCategory;

    const filteredRecipes = this.data.recipes.filter((recipe) => {
      const matchesCategory = selectedCategory === CATEGORY_ALL || recipe.category === selectedCategory;
      const searchPool = [
        recipe.name,
        recipe.category,
        recipe.notes,
        recipe.tags.join(" "),
        recipe.ingredients.map((ingredient) => ingredient.name).join(" ")
      ]
        .join(" ")
        .toLowerCase();

      return matchesCategory && (!keyword || searchPool.includes(keyword));
    });

    this.setData({ filteredRecipes });
  },

  goCreate() {
    wx.navigateTo({ url: "/pages/edit/edit" });
  },

  goDetail(event: WechatMiniprogram.TouchEvent) {
    const id = String(event.currentTarget.dataset.id);
    wx.navigateTo({ url: `/pages/detail/detail?id=${id}` });
  },

  openRandom() {
    const recipe = this.data.randomRecipe;
    if (recipe) {
      wx.navigateTo({ url: `/pages/detail/detail?id=${recipe.id}` });
    }
  }
});
