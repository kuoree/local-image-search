const { contextBridge, ipcRenderer } = require("electron");

const call = (name) => (...args) => ipcRenderer.invoke(name, ...args);
contextBridge.exposeInMainWorld("desktop", {
  platform: process.platform,
  pick: call("pick"),
  list: call("list"),
  read: call("read"),
  reveal: call("reveal"),
  copy: call("copy"),
  forget: call("forget"),
});
