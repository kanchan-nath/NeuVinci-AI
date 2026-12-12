/**
 * Optional swappable Electron shell adapter for NeuVinci AI.
 * Hosts the exact same apps/web-ui/dist bundle and FastAPI sidecar contract as apps/desktop-tauri.
 */

const path = require("path");
const { app, BrowserWindow, Menu } = require("electron");

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1180,
    minHeight: 720,
    title: "NeuVinci AI",
    backgroundColor: "#17181c",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const distIndex = path.join(__dirname, "..", "web-ui", "dist", "index.html");
  win.loadFile(distIndex);
}

app.whenReady().then(() => {
  const template = [
    { role: "appMenu" },
    { label: "File", submenu: [{ role: "close" }] },
    { label: "Edit", submenu: [{ role: "undo" }, { role: "redo" }, { role: "copy" }, { role: "paste" }] },
    { label: "Timeline", submenu: [{ label: "Split Clip (Cmd+B)", accelerator: "CmdOrCtrl+B" }] },
    { label: "Fairlight", submenu: [{ label: "Master -14 LUFS" }] },
    { label: "Color", submenu: [{ label: "Apply Facecam Pro" }] },
    { label: "Deliver", submenu: [{ label: "Export VideoToolbox" }] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
