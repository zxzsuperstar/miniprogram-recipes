import type { Ingredient, Recipe, RecipeCategory } from "../../types/recipe";
import { createRecipeId, getRecipeById, saveRecipe } from "../../utils/storage";

const CATEGORIES: RecipeCategory[] = ["家常菜", "汤", "主食", "甜品", "快手菜", "其他"];

Page({
  data: {
    id: "",
    name: "",
    categoryIndex: 0,
    categories: CATEGORIES,
    image: "",
    ingredients: [{ name: "", amount: "" }] as Ingredient[],
    steps: [""] as string[],
    tagText: "",
    rating: 3,
    notes: "",
    createdAt: ""
  },

  onLoad(options: Record<string, string | undefined>) {
    const id = options.id;
    if (!id) {
      return;
    }

    const recipe = getRecipeById(id);
    if (!recipe) {
      wx.showToast({ title: "菜谱不存在", icon: "none" });
      return;
    }

    const categoryIndex = Math.max(0, CATEGORIES.indexOf(recipe.category));
    this.setData({
      id: recipe.id,
      name: recipe.name,
      categoryIndex,
      image: recipe.image,
      ingredients: recipe.ingredients.length ? recipe.ingredients : [{ name: "", amount: "" }],
      steps: recipe.steps.length ? recipe.steps : [""],
      tagText: recipe.tags.join(","),
      rating: recipe.rating,
      notes: recipe.notes,
      createdAt: recipe.createdAt
    });
  },

  onNameInput(event: WechatMiniprogram.Input) {
    this.setData({ name: event.detail.value });
  },

  onCategoryChange(event: WechatMiniprogram.PickerChange) {
    this.setData({ categoryIndex: Number(event.detail.value) });
  },

  onTagInput(event: WechatMiniprogram.Input) {
    this.setData({ tagText: event.detail.value });
  },

  onRatingChange(event: WechatMiniprogram.SliderChange) {
    this.setData({ rating: Number(event.detail.value) });
  },

  onNotesInput(event: WechatMiniprogram.Input) {
    this.setData({ notes: event.detail.value });
  },

  chooseImage() {
    wx.chooseMedia({
      count: 1,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: (res) => {
        const file = res.tempFiles[0];
        if (file) {
          wx.saveFile({
            tempFilePath: file.tempFilePath,
            success: (saveResult) => {
              this.setData({ image: saveResult.savedFilePath });
            },
            fail: () => {
              this.setData({ image: file.tempFilePath });
            }
          });
        }
      }
    });
  },

  addIngredient() {
    this.setData({ ingredients: [...this.data.ingredients, { name: "", amount: "" }] });
  },

  removeIngredient(event: WechatMiniprogram.TouchEvent) {
    const index = Number(event.currentTarget.dataset.index);
    const ingredients = this.data.ingredients.filter((_, itemIndex) => itemIndex !== index);
    this.setData({ ingredients: ingredients.length ? ingredients : [{ name: "", amount: "" }] });
  },

  onIngredientInput(event: WechatMiniprogram.Input) {
    const index = Number(event.currentTarget.dataset.index);
    const field = String(event.currentTarget.dataset.field) as keyof Ingredient;
    const ingredients = this.data.ingredients.map((ingredient, itemIndex) => {
      if (itemIndex !== index) {
        return ingredient;
      }
      return { ...ingredient, [field]: event.detail.value };
    });
    this.setData({ ingredients });
  },

  addStep() {
    this.setData({ steps: [...this.data.steps, ""] });
  },

  removeStep(event: WechatMiniprogram.TouchEvent) {
    const index = Number(event.currentTarget.dataset.index);
    const steps = this.data.steps.filter((_, itemIndex) => itemIndex !== index);
    this.setData({ steps: steps.length ? steps : [""] });
  },

  onStepInput(event: WechatMiniprogram.Input) {
    const index = Number(event.currentTarget.dataset.index);
    const steps = this.data.steps.map((step, itemIndex) => (itemIndex === index ? event.detail.value : step));
    this.setData({ steps });
  },

  save() {
    const name = this.data.name.trim();
    if (!name) {
      wx.showToast({ title: "先写菜名", icon: "none" });
      return;
    }

    const now = new Date().toISOString();
    const recipe: Recipe = {
      id: this.data.id || createRecipeId(),
      name,
      category: CATEGORIES[this.data.categoryIndex],
      image: this.data.image,
      ingredients: this.data.ingredients
        .map((ingredient) => ({ name: ingredient.name.trim(), amount: ingredient.amount.trim() }))
        .filter((ingredient) => ingredient.name || ingredient.amount),
      steps: this.data.steps.map((step) => step.trim()).filter(Boolean),
      tags: this.data.tagText
        .split(/[,，]/)
        .map((tag) => tag.trim())
        .filter(Boolean),
      rating: this.data.rating,
      notes: this.data.notes.trim(),
      lastCookedAt: now,
      createdAt: this.data.createdAt || now,
      updatedAt: now
    };

    saveRecipe(recipe);
    wx.showToast({ title: "已保存", icon: "success" });
    setTimeout(() => {
      wx.navigateBack();
    }, 450);
  }
});
