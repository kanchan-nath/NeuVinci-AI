const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("neuvinciDesktop", {
  shell: "electron",
  sidecarUrl: "http://localhost:8430",
});
