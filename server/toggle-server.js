const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const SERVER_JS = path.join(__dirname, "server.js");
const PID_FILE = path.join(__dirname, "server.pid");
const ADDRESS_FILE = path.join(__dirname, "server-address.txt");
const LOG_FILE = path.join(__dirname, "server.log");
const ERR_FILE = path.join(__dirname, "server.err.log");

function readPid() {
  if (!fs.existsSync(PID_FILE)) {
    return 0;
  }
  return Number(fs.readFileSync(PID_FILE, "utf8").trim()) || 0;
}

function isRunning(pid) {
  if (!pid) {
    return false;
  }
  if (process.platform === "win32") {
    try {
      const output = execFileSync("tasklist", ["/FI", `PID eq ${pid}`, "/FO", "CSV", "/NH"], {
        encoding: "utf8",
        windowsHide: true
      });
      return output.includes(`"${pid}"`) || output.includes(`,${pid},`);
    } catch (error) {
      return false;
    }
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return false;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function startServer() {
  const out = fs.openSync(LOG_FILE, "a");
  const err = fs.openSync(ERR_FILE, "a");
  const child = spawn(process.execPath, [SERVER_JS], {
    cwd: ROOT,
    detached: true,
    stdio: ["ignore", out, err],
    windowsHide: true
  });
  child.unref();

  for (let i = 0; i < 20; i += 1) {
    await sleep(250);
    if (fs.existsSync(PID_FILE) && fs.existsSync(ADDRESS_FILE)) {
      break;
    }
  }

  console.log("菜谱同步服务器已启动。");
  printAddress();
}

async function stopServer(pid) {
  let killedWithTaskkill = false;
  if (process.platform === "win32") {
    try {
      execFileSync("taskkill", ["/PID", String(pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true
      });
      killedWithTaskkill = true;
    } catch (error) {
      // The process may have already exited.
      killedWithTaskkill = true;
    }
  } else {
    try {
      process.kill(pid, "SIGTERM");
    } catch (error) {
      // The process may have already exited.
    }
  }

  if (!killedWithTaskkill) {
    for (let i = 0; i < 20; i += 1) {
      await sleep(150);
      if (!isRunning(pid)) {
        break;
      }
    }
  }

  if (fs.existsSync(PID_FILE)) {
    fs.unlinkSync(PID_FILE);
  }

  console.log("菜谱同步服务器已关闭。");
}

function printAddress() {
  if (fs.existsSync(ADDRESS_FILE)) {
    console.log("");
    console.log(fs.readFileSync(ADDRESS_FILE, "utf8").trim());
    console.log("");
    return;
  }
  console.log("地址文件暂未生成，请稍后查看 server/server-address.txt。");
}

(async () => {
  const pid = readPid();
  if (pid) {
    await stopServer(pid);
  } else {
    await startServer();
  }
})().catch((error) => {
  console.error(`操作失败：${error.message || error}`);
  process.exitCode = 1;
});
