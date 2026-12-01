import express, { Request, Response } from "express";
import path from "node:path";
import fs from "node:fs/promises";
import { Sheet, newSheet } from "@poly-sheets/types";

//imports the service that stores spreadhseet data in SQLite
import { FormulaSheetService, SQLiteSheetService } from "sheet-svc";
import { DAGComputeService } from "compute-svc";
import { readCSV } from "./csv.ts";
import { viewSheet } from "./viewSheet.ts";
import createRouter from "./api.ts";
import websockets from "./websockets.ts";
import wsServer from "./ws-server.ts";
import createProxy from "./proxy.ts";
import { LoadBalancer } from "./lb.ts";

const port = process.env.PORT || 3000;
const host = process.env.APP_IP || "0.0.0.0";

// Get the IP:Port for both compute services from environment
const computeHost1 = process.env.COMPUTE_IP_1 || "0.0.0.0";
const computePort1 = parseInt(process.env.COMPUTE_PORT_1 || "3002");
const computeHost2 = process.env.COMPUTE_IP_2 || "0.0.0.0";
const computePort2 = parseInt(process.env.COMPUTE_PORT_2 || "3004");

//alternate requests between the two compute instances (assignment 8)
const computeLB = new LoadBalancer([
  { host: computeHost1, port: computePort1 },
  { host: computeHost2, port: computePort2 },
]);

const useSPA = !!process.env.STATIC;
const publicDir = path.resolve("public");
const staticDir = path.resolve(process.env.STATIC || "public");
const templateDir = path.resolve(process.env.TEMPLATES || "public/templates");
const app = express();

app.use(express.static(staticDir, useSPA ? { index: false } : {}));
app.use(express.urlencoded()); // for parsing application/x-www-form-urlencoded

//pass load balancer to the API proxy.
app.use("/api", createProxy(computeLB));

if (useSPA) {
  // Explicitly send public/index.html for /, regardless of STATIC value
  app.get("/", (req: Request, res: Response) => {
    res.sendFile("index.html", { root: publicDir });
  });

  // Send index.html in STATIC directory for any route starting with /app
  app.get(/\/app(.*)/, (req: Request, res: Response) => {
    res.sendFile("index.html", { root: staticDir });
  });
}

app.post("/app", (req: Request, res: Response) => {
  const { sheetName, nrows, ncols, template } = req.body;

  if (!template) {
    const columns = ncols ? parseInt(ncols) : 10;
    const rows = nrows ? parseInt(nrows) : 50;
    const name = sheetName || "New Sheet";

    const sheet = newSheet(columns, rows, name);

    redirectToSheet(sheet);
  } else {
    readCSV(template as string, templateDir)
      .then((sheet) => {
        redirectToSheet(sheet);
      })
      .catch((err: Error) => {
        res.sendStatus(404);
      });
  }

  async function redirectToSheet(sheet: Sheet) {
    try {
      //Choose the Compute server using LoadBalancer.
      const { host, port } = computeLB.chooseTarget();

      const response = await fetch(`http://${host}:${port}/api/sheets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sheet),
      });

      if (!response.ok) {
        res.sendStatus(502);
        return;
      }

      const { id } = (await response.json()) as { id: string };
      res.redirect(`/app/${id}`);
    } catch {
      res.sendStatus(502);
    }
  }
});



//saves http server so we can add websocket support.
//app.listen() starts the server & returns its http server object.
const server = app.listen(port, () => {
  const showServerLocMsg: string = `Server listening at port ${port} at IPv4 0.0.0.0`;
  console.log(showServerLocMsg);
});

//use the load balancer for websocket requests.
websockets(server, wsServer(computeLB));
