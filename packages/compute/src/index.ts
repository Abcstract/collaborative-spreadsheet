import express, { Request, Response } from "express";
import { SheetCache } from "./sheet-cache.ts";
import createRouter from "./api.ts";

const port = process.env.COMPUTE_PORT || "3002";
const host = process.env.COMPUTE_IP || "0.0.0.0";
const storageHost = process.env.STORAGE_IP || host;
const storagePort = process.env.STORAGE_PORT || "3001";

// Get the IP:PORT for the message queue from env
const mqueueHost = process.env.MQUEUE_IP || host;
const mqueuePort = process.env.MQUEUE_PORT || "3099";

const app = express();
const sheetCache = new SheetCache(
  storageHost, parseInt(storagePort),
  mqueueHost, parseInt(mqueuePort)
);
const computeService = sheetCache.computeService;

app.use("/api", createRouter(
  computeService,
  sheetCache,
));

// Start the server
const server = app.listen(parseInt(port), host, (err: Error | undefined) => {
  if (typeof err === "undefined") {
    const addrInfo = server.address();
    const { address, port } = addrInfo && typeof addrInfo === "object" ? addrInfo : {};
    console.log(`Server running at http://${address}:${port}`);
  } else {
    console.log("Server NOT running: ", err);
  }
});
