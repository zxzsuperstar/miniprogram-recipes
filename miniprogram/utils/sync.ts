import type { Recipe } from "../types/recipe";
import { getRecipes, saveRecipe } from "./storage";

const SERVER_URL_KEY = "recipe-notebook:server-url";
const DEFAULT_SERVER_URL = "http://LAPTOP-AUDC075J:8787";
let autoSyncPromise: Promise<AutoSyncResult> | null = null;

export interface RemoteRecipeSummary {
  id: string;
  name: string;
  updatedAt: string;
  category: string;
  hasImage: boolean;
}

export interface SyncRecipePayload {
  recipe: Recipe;
  imageBase64: string;
  imageExt: string;
}

export interface AutoSyncResult {
  downloaded: number;
  skipped: number;
}

export function getServerUrl(): string {
  return (wx.getStorageSync(SERVER_URL_KEY) as string) || DEFAULT_SERVER_URL;
}

export function setServerUrl(url: string): void {
  wx.setStorageSync(SERVER_URL_KEY, normalizeServerUrl(url));
}

export function normalizeServerUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

export function requestJson<T>(serverUrl: string, path: string, method: "GET" | "POST" = "GET", data?: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const url = `${normalizeServerUrl(serverUrl)}${path}`;
    wx.request({
      url,
      method,
      data,
      timeout: 10000,
      header: {
        "content-type": "application/json"
      },
      success: (res) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(res.data as T);
        } else {
          const body = res.data as { error?: string } | string | undefined;
          const message = typeof body === "object" && body?.error ? body.error : "";
          reject(new Error(`服务器返回 ${res.statusCode}${message ? `：${message}` : ""}`));
        }
      },
      fail: (error) => {
        reject(new Error(formatNetworkError(url, error.errMsg || "")));
      }
    });
  });
}

export function getManifest(serverUrl: string): Promise<{ recipes: RemoteRecipeSummary[] }> {
  return requestJson(serverUrl, "/api/manifest");
}

export function uploadRecipe(serverUrl: string, payload: SyncRecipePayload): Promise<{ ok: boolean; recipe: Recipe }> {
  return requestJson(serverUrl, "/api/recipes", "POST", payload);
}

export function downloadRecipe(serverUrl: string, id: string): Promise<SyncRecipePayload> {
  return requestJson(serverUrl, `/api/recipes/${encodeURIComponent(id)}`);
}

export function autoSyncFromServer(serverUrl = getServerUrl()): Promise<AutoSyncResult> {
  if (autoSyncPromise) {
    return autoSyncPromise;
  }

  autoSyncPromise = doAutoSyncFromServer(serverUrl).finally(() => {
    autoSyncPromise = null;
  });

  return autoSyncPromise;
}

async function doAutoSyncFromServer(serverUrl: string): Promise<AutoSyncResult> {
  const manifest = await getManifest(serverUrl);
  const localById = new Map(getRecipes().map((recipe) => [recipe.id, recipe]));
  const targets = manifest.recipes.filter((remote) => {
    const local = localById.get(remote.id);
    if (!local) {
      return true;
    }
    return (Date.parse(remote.updatedAt) || 0) > (Date.parse(local.updatedAt) || 0);
  });

  const downloadedPayloads = await runWithLimit(targets, 3, (item) => downloadRecipe(serverUrl, item.id));
  let downloaded = 0;

  for (const payload of downloadedPayloads) {
    saveRecipe(await saveDownloadedRecipe(payload));
    downloaded += 1;
  }

  return {
    downloaded,
    skipped: manifest.recipes.length - targets.length
  };
}

export function readImageAsBase64(filePath: string): Promise<{ imageBase64: string; imageExt: string }> {
  if (!filePath || /^https?:\/\//.test(filePath)) {
    return Promise.resolve({ imageBase64: "", imageExt: "" });
  }

  return new Promise((resolve) => {
    wx.getFileSystemManager().readFile({
      filePath,
      encoding: "base64",
      success: (res) => {
        resolve({
          imageBase64: String(res.data || ""),
          imageExt: getFileExt(filePath)
        });
      },
      fail: () => {
        resolve({ imageBase64: "", imageExt: "" });
      }
    });
  });
}

export function saveBase64Image(id: string, imageBase64: string, imageExt: string): Promise<string> {
  if (!imageBase64) {
    return Promise.resolve("");
  }

  const ext = imageExt || "jpg";
  const filePath = `${wx.env.USER_DATA_PATH}/${id}-cover.${ext}`;

  return new Promise((resolve) => {
    wx.getFileSystemManager().writeFile({
      filePath,
      data: imageBase64,
      encoding: "base64",
      success: () => resolve(filePath),
      fail: () => resolve("")
    });
  });
}

export async function saveDownloadedRecipe(payload: SyncRecipePayload): Promise<Recipe> {
  const imagePath = await saveBase64Image(payload.recipe.id, payload.imageBase64, payload.imageExt);
  return {
    ...payload.recipe,
    image: imagePath || payload.recipe.image || ""
  };
}

function getFileExt(filePath: string): string {
  const cleanPath = filePath.split("?")[0];
  const ext = cleanPath.slice(cleanPath.lastIndexOf(".") + 1).toLowerCase();
  return ext && ext.length <= 5 ? ext : "jpg";
}

function formatNetworkError(url: string, errMsg: string): string {
  const detail = errMsg ? `\n\n原始错误：${errMsg}` : "";

  if (errMsg.includes("timeout")) {
    return `连接超时：${url}。请确认电脑服务器已启动，手机和电脑在同一个 Wi-Fi，且 Windows 防火墙允许 8787 端口。${detail}`;
  }
  if (errMsg.includes("url not in domain list") || errMsg.includes("合法域名")) {
    return [
      "微信运行环境拦截了这个地址。",
      "",
      "如果你在开发者工具模拟器里运行：确认已勾选“不校验合法域名、web-view、TLS 版本以及 HTTPS 证书”，然后清缓存并重新编译。",
      "",
      "如果你在手机预览版/体验版里运行：这个勾选项通常不生效，HTTP 局域网地址仍可能被拦截。请改用“真机调试”，或把电脑服务器换成 HTTPS 合法域名/内网穿透地址。",
      "",
      `当前地址：${url}`,
      detail.trim()
    ]
      .filter(Boolean)
      .join("\n");
  }
  if (errMsg.includes("ERR_CONNECTION_REFUSED") || errMsg.includes("fail")) {
    return `无法连接服务器：${url}。请确认服务器已启动、防火墙允许 8787 端口、地址填写的是电脑局域网 IP。${detail}`;
  }
  return errMsg ? `网络错误：${errMsg}\n\n当前地址：${url}` : `无法连接服务器：${url}`;
}

async function runWithLimit<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let nextIndex = 0;

  async function runNext() {
    const index = nextIndex;
    nextIndex += 1;
    if (index >= items.length) {
      return;
    }
    results[index] = await worker(items[index]);
    await runNext();
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, runNext));
  return results;
}
