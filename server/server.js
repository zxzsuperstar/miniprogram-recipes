const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");

const PORT = Number(process.env.PORT || 8787);
const DATA_DIR = path.join(__dirname, "recipes-data");
const RECIPES_DIR = path.join(DATA_DIR, "recipes");
const PID_FILE = path.join(__dirname, "server.pid");

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(JSON.stringify(data));
}

function sendText(res, status, text) {
  res.writeHead(status, {
    "Content-Type": "text/plain; charset=utf-8",
    "Access-Control-Allow-Origin": "*"
  });
  res.end(text);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 30 * 1024 * 1024) {
        req.destroy();
        reject(new Error("Request body is too large"));
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function safeId(id) {
  return String(id || "").replace(/[^a-zA-Z0-9_-]/g, "");
}

function safeFolderName(name) {
  return String(name || "未命名菜谱")
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .replace(/\s+/g, " ")
    .slice(0, 48) || "未命名菜谱";
}

function readRecipeFromDir(dir) {
  const file = path.join(dir, "recipe.json");
  if (!fs.existsSync(file)) {
    return null;
  }
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function findRecipeDir(id) {
  const safe = safeId(id);
  ensureDir(RECIPES_DIR);

  const exact = path.join(RECIPES_DIR, safe);
  if (fs.existsSync(path.join(exact, "recipe.json"))) {
    return exact;
  }

  const candidates = fs
    .readdirSync(RECIPES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(RECIPES_DIR, entry.name));

  return (
    candidates.find((dir) => {
      const recipe = readRecipeFromDir(dir);
      return recipe && recipe.id === safe;
    }) || null
  );
}

function getRecipeDir(id, name) {
  const safe = safeId(id);
  if (name) {
    return path.join(RECIPES_DIR, `${safeFolderName(name)}_${safe}`);
  }
  return findRecipeDir(safe) || path.join(RECIPES_DIR, safe);
}

function getRecipeJsonPath(id) {
  return path.join(getRecipeDir(id), "recipe.json");
}

function readRecipe(id) {
  const dir = findRecipeDir(id);
  if (!dir) {
    return null;
  }
  const file = path.join(dir, "recipe.json");
  if (!fs.existsSync(file)) {
    return null;
  }
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function listRecipes() {
  ensureDir(RECIPES_DIR);
  return fs
    .readdirSync(RECIPES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => readRecipeFromDir(path.join(RECIPES_DIR, entry.name)))
    .filter(Boolean)
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

function getImageExt(imageName) {
  const ext = path.extname(imageName || "").replace(".", "").toLowerCase();
  return ext || "jpg";
}

function mimeFromExt(ext) {
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  return "image/jpeg";
}

function getLanAddresses() {
  return getLanEntries().map((entry) => entry.url);
}

function getLanEntries() {
  const interfaces = os.networkInterfaces();
  const addresses = [];
  Object.entries(interfaces).forEach(([name, items]) => {
    (items || []).forEach((item) => {
      if (item.family === "IPv4" && !item.internal) {
        addresses.push({
          name,
          address: item.address,
          url: `http://${item.address}:${PORT}`
        });
      }
    });
  });
  return addresses;
}

function getPreferredLanUrl() {
  const entries = getLanEntries();
  const realNic = entries.find((entry) => {
    const name = entry.name.toLowerCase();
    const isVirtual = /vmware|virtual|wsl|hyper-v|loopback|pseudo/.test(name);
    const isRealName = /wlan|wi-fi|wifi|无线|以太网|ethernet/.test(name);
    return !isVirtual && isRealName && /^192\.168\./.test(entry.address);
  });
  const privateLan = entries.find((entry) => /^192\.168\./.test(entry.address));
  const anyLan = entries[0];
  return (realNic || privateLan || anyLan)?.url || `http://127.0.0.1:${PORT}`;
}

function saveRecipe(payload) {
  const recipe = payload.recipe;
  if (!recipe || !recipe.id || !recipe.name) {
    throw new Error("Missing recipe id or name");
  }

  const id = safeId(recipe.id);
  const oldDir = findRecipeDir(id);
  const dir = getRecipeDir(id, recipe.name);
  if (oldDir && oldDir !== dir) {
    ensureDir(path.dirname(dir));
    if (!fs.existsSync(dir)) {
      fs.renameSync(oldDir, dir);
    }
  }
  ensureDir(dir);

  const savedRecipe = {
    ...recipe,
    id,
    image: "",
    serverImage: ""
  };

  if (payload.imageBase64) {
    const ext = getImageExt(payload.imageExt || "jpg");
    const imageName = `cover.${ext}`;
    fs.writeFileSync(path.join(dir, imageName), Buffer.from(payload.imageBase64, "base64"));
    savedRecipe.serverImage = imageName;
  } else {
    const old = readRecipe(id);
    if (old && old.serverImage) {
      savedRecipe.serverImage = old.serverImage;
    }
  }

  fs.writeFileSync(path.join(dir, "recipe.json"), `${JSON.stringify(savedRecipe, null, 2)}\n`, "utf8");
  return savedRecipe;
}

function migrateRecipeFolders() {
  ensureDir(RECIPES_DIR);
  fs.readdirSync(RECIPES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .forEach((entry) => {
      const currentDir = path.join(RECIPES_DIR, entry.name);
      const recipe = readRecipeFromDir(currentDir);
      if (!recipe || !recipe.id || !recipe.name) {
        return;
      }

      const targetDir = getRecipeDir(recipe.id, recipe.name);
      if (currentDir === targetDir || fs.existsSync(targetDir)) {
        return;
      }

      fs.renameSync(currentDir, targetDir);
    });
}

function withImageData(recipe) {
  if (!recipe || !recipe.serverImage) {
    return { recipe, imageBase64: "", imageExt: "" };
  }

  const imagePath = path.join(getRecipeDir(recipe.id), recipe.serverImage);
  if (!fs.existsSync(imagePath)) {
    return { recipe, imageBase64: "", imageExt: "" };
  }

  return {
    recipe,
    imageBase64: fs.readFileSync(imagePath).toString("base64"),
    imageExt: getImageExt(recipe.serverImage)
  };
}

async function handleRequest(req, res) {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  if (req.method === "OPTIONS") {
    sendJson(res, 200, { ok: true });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/health") {
    sendJson(res, 200, {
      ok: true,
      name: "recipe-notebook-server",
      lanUrls: getLanAddresses()
    });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/manifest") {
    const recipes = listRecipes().map((recipe) => ({
      id: recipe.id,
      name: recipe.name,
      updatedAt: recipe.updatedAt,
      category: recipe.category,
      hasImage: Boolean(recipe.serverImage)
    }));
    sendJson(res, 200, { recipes });
    return;
  }

  const recipeMatch = url.pathname.match(/^\/api\/recipes\/([^/]+)$/);
  if (req.method === "GET" && recipeMatch) {
    const recipe = readRecipe(recipeMatch[1]);
    if (!recipe) {
      sendJson(res, 404, { error: "Recipe not found" });
      return;
    }
    sendJson(res, 200, withImageData(recipe));
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/recipes") {
    try {
      const payload = JSON.parse(await readBody(req));
      const recipe = saveRecipe(payload);
      sendJson(res, 200, { ok: true, recipe });
    } catch (error) {
      sendJson(res, 400, { error: error.message || "Invalid request" });
    }
    return;
  }

  const imageMatch = url.pathname.match(/^\/images\/([^/]+)\/([^/]+)$/);
  if (req.method === "GET" && imageMatch) {
    const id = safeId(imageMatch[1]);
    const fileName = path.basename(imageMatch[2]);
    const imagePath = path.join(getRecipeDir(id), fileName);
    if (!fs.existsSync(imagePath)) {
      sendText(res, 404, "Image not found");
      return;
    }
    const ext = getImageExt(fileName);
    res.writeHead(200, {
      "Content-Type": mimeFromExt(ext),
      "Access-Control-Allow-Origin": "*"
    });
    fs.createReadStream(imagePath).pipe(res);
    return;
  }

  sendJson(res, 404, { error: "Not found" });
}

ensureDir(RECIPES_DIR);
migrateRecipeFolders();

http
  .createServer((req, res) => {
    handleRequest(req, res).catch((error) => {
      sendJson(res, 500, { error: error.message || "Server error" });
    });
  })
  .listen(PORT, "0.0.0.0", () => {
    fs.writeFileSync(PID_FILE, String(process.pid), "utf8");
    const preferredUrl = getPreferredLanUrl();
    const hostName = os.hostname();
    const hostUrls = [`http://${hostName}:8787`, `http://${hostName}.local:8787`];
    fs.writeFileSync(
      path.join(__dirname, "server-address.txt"),
      [
        `小程序同步页建议填写：${preferredUrl}`,
        "",
        "可尝试的电脑名固定地址：",
        ...hostUrls,
        "",
        "如果电脑名地址打不开，请使用上面的局域网 IP，并在路由器里给这台电脑设置 DHCP 地址保留。",
        "",
        "所有检测到的地址：",
        ...getLanAddresses()
      ].join("\n") + "\n",
      "utf8"
    );
    console.log(`Recipe server is running on port ${PORT}`);
    console.log(`Suggested Mini Program URL: ${preferredUrl}`);
    console.log("LAN URLs:");
    getLanAddresses().forEach((address) => console.log(`  ${address}`));
    console.log(`Data directory: ${DATA_DIR}`);
  });

function cleanupPidFile() {
  try {
    if (fs.existsSync(PID_FILE) && fs.readFileSync(PID_FILE, "utf8").trim() === String(process.pid)) {
      fs.unlinkSync(PID_FILE);
    }
  } catch (error) {
    // Nothing useful to do during process shutdown.
  }
}

process.on("SIGINT", () => {
  cleanupPidFile();
  process.exit(0);
});

process.on("SIGTERM", () => {
  cleanupPidFile();
  process.exit(0);
});

process.on("exit", cleanupPidFile);
