import { getRecipes, saveRecipe } from "../../utils/storage";
import {
  downloadRecipe,
  getManifest,
  getServerUrl,
  readImageAsBase64,
  saveDownloadedRecipe,
  setServerUrl,
  uploadRecipe
} from "../../utils/sync";

type SyncStatus = "pending" | "localNewer" | "remoteNewer" | "synced";

interface SyncItem {
  id: string;
  name: string;
  status: SyncStatus;
  statusText: string;
  updatedAtText: string;
  canUpload: boolean;
  canDownload: boolean;
}

Page({
  data: {
    serverUrl: "",
    loading: false,
    error: "",
    items: [] as SyncItem[],
    counts: {
      pending: 0,
      localNewer: 0,
      remoteNewer: 0,
      synced: 0
    }
  },

  onLoad() {
    this.setData({ serverUrl: getServerUrl() });
  },

  onShow() {
    if (this.data.items.length) {
      this.refresh();
    }
  },

  onServerUrlInput(event: WechatMiniprogram.Input) {
    this.setData({ serverUrl: event.detail.value });
  },

  saveServerUrl() {
    setServerUrl(this.data.serverUrl);
    this.setData({ serverUrl: getServerUrl() });
    wx.showToast({ title: "已保存", icon: "success" });
  },

  async refresh() {
    this.setData({ loading: true, error: "" });

    try {
      setServerUrl(this.data.serverUrl);
      const serverUrl = getServerUrl();
      const localRecipes = getRecipes();
      const remote = await getManifest(serverUrl);
      const remoteById = new Map(remote.recipes.map((recipe) => [recipe.id, recipe]));
      const localById = new Map(localRecipes.map((recipe) => [recipe.id, recipe]));
      const ids = Array.from(new Set([...localById.keys(), ...remoteById.keys()]));

      const items = ids
        .map((id) => {
          const local = localById.get(id);
          const remoteRecipe = remoteById.get(id);
          const name = local?.name || remoteRecipe?.name || "未命名菜谱";
          const localTime = local ? Date.parse(local.updatedAt) || 0 : 0;
          const remoteTime = remoteRecipe ? Date.parse(remoteRecipe.updatedAt) || 0 : 0;
          let status: SyncStatus = "synced";

          if (local && !remoteRecipe) {
            status = "pending";
          } else if (local && remoteRecipe && localTime > remoteTime) {
            status = "localNewer";
          } else if ((!local && remoteRecipe) || (local && remoteRecipe && remoteTime > localTime)) {
            status = "remoteNewer";
          }

          return this.toSyncItem(id, name, status, local?.updatedAt || remoteRecipe?.updatedAt || "");
        })
        .sort((a, b) => statusWeight(a.status) - statusWeight(b.status));

      this.setData({
        serverUrl,
        items,
        counts: countItems(items)
      });
    } catch (error) {
      this.setData({ error: error instanceof Error ? error.message : "同步检查失败" });
    } finally {
      this.setData({ loading: false });
    }
  },

  toSyncItem(id: string, name: string, status: SyncStatus, updatedAt: string): SyncItem {
    const statusTextMap: Record<SyncStatus, string> = {
      pending: "未上传",
      localNewer: "本地较新",
      remoteNewer: "可下载",
      synced: "已同步"
    };

    return {
      id,
      name,
      status,
      statusText: statusTextMap[status],
      updatedAtText: formatDate(updatedAt),
      canUpload: status === "pending" || status === "localNewer",
      canDownload: status === "remoteNewer"
    };
  },

  async uploadOne(event: WechatMiniprogram.TouchEvent) {
    const id = String(event.currentTarget.dataset.id);
    const recipe = getRecipes().find((item) => item.id === id);
    if (!recipe) {
      wx.showToast({ title: "本地菜谱不存在", icon: "none" });
      return;
    }

    wx.showLoading({ title: "上传中" });
    try {
      const image = await readImageAsBase64(recipe.image);
      await uploadRecipe(getServerUrl(), {
        recipe,
        imageBase64: image.imageBase64,
        imageExt: image.imageExt
      });
      wx.showToast({ title: "已上传", icon: "success" });
      this.refresh();
    } catch (error) {
      showError("上传失败", error);
    } finally {
      wx.hideLoading();
    }
  },

  async downloadOne(event: WechatMiniprogram.TouchEvent) {
    const id = String(event.currentTarget.dataset.id);
    wx.showLoading({ title: "下载中" });

    try {
      const payload = await downloadRecipe(getServerUrl(), id);
      saveRecipe(await saveDownloadedRecipe(payload));
      wx.showToast({ title: "已下载", icon: "success" });
      this.refresh();
    } catch (error) {
      showError("下载失败", error);
    } finally {
      wx.hideLoading();
    }
  }
});

function statusWeight(status: SyncStatus): number {
  const weights: Record<SyncStatus, number> = {
    pending: 1,
    localNewer: 2,
    remoteNewer: 3,
    synced: 4
  };
  return weights[status];
}

function countItems(items: SyncItem[]) {
  return items.reduce(
    (counts, item) => {
      counts[item.status] += 1;
      return counts;
    },
    {
      pending: 0,
      localNewer: 0,
      remoteNewer: 0,
      synced: 0
    }
  );
}

function formatDate(value: string): string {
  if (!value) {
    return "无时间";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "无时间";
  }

  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  const hour = `${date.getHours()}`.padStart(2, "0");
  const minute = `${date.getMinutes()}`.padStart(2, "0");
  return `${month}-${day} ${hour}:${minute}`;
}

function showError(title: string, error: unknown) {
  wx.showModal({
    title,
    content: error instanceof Error ? error.message : title,
    showCancel: false
  });
}
