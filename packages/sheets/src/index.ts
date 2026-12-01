import express, { Request, Response } from "express";
import path from "node:path";
import fs from "node:fs/promises";
import { Sheet, newSheet } from "@poly-sheets/types";

//imports the service that stores spreadhseet data in SQLite
import { FormulaSheetService, SQLiteSheetService } from "sheet-svc";

import { DAGComputeService } from "compute-svc";

// TODO [Assignment 7] remove (or comment out)
//      the services imports above
//      (the ones added in Assignments 5 & 6)

import { readCSV } from "./csv.ts";
import { viewSheet } from "./viewSheet.ts";

import createRouter from "./api.ts";

// TODO: [Assignment 7] Replace the router import
// with the API proxy during Step 4.
//
// import apiProxy from "./proxy.ts";

// WebSocket imports from previous assignments
import websockets from "./websockets.ts";
import wsServer from "./ws-server.ts";
import createProxy from "./proxy.ts";

// TODO: [Assignment 8] add this import:
//
//   import { LoadBalancer } from "./lb.ts";

const port = process.env.PORT || 3000;
const host = process.env.APP_IP || "0.0.0.0";

// Get the IP:Port for both compute services from environment
const computeHost1 = process.env.COMPUTE_IP_1 || "0.0.0.0";
const computePort1 = parseInt(process.env.COMPUTE_PORT_1 || "3002");
const computeHost2 = process.env.COMPUTE_IP_2 || "0.0.0.0";
const computePort2 = parseInt(process.env.COMPUTE_PORT_2 || "3004");
// Keep Increment 7 routing working until LoadBalancer is implemented.
const computeHost = process.env.COMPUTE_IP || computeHost1;
const computePort = process.env.COMPUTE_PORT || String(computePort1);

// TODO: [Assignment 8] Create a load balancer for the two
//     compute hosts. See lb.ts for the format of the
//     configuration object.
//
// const computeLB = new LoadBalancer(...);

const useSPA = !!process.env.STATIC;
const publicDir = path.resolve("public");
const staticDir = path.resolve(process.env.STATIC || "public");
const templateDir = path.resolve(process.env.TEMPLATES || "public/templates");

const app = express();

//creates SQLite service used by botht he http api and webssockets
//const sheetService = new FormulaSheetService(new SQLiteSheetService());

//const computeService = new DAGComputeService(sheetService);

// TODO: [Assignment 7] remove or comment out the above
//       definitions for sheetService and computeService

app.use(express.static(staticDir, useSPA ? { index: false } : {}));
app.use(express.urlencoded()); // for parsing application/x-www-form-urlencoded

app.use("/api", createProxy(computeHost, parseInt(computePort)));

// TODO: [Assignment 8] Replace the arguments to `apiProxy` in the
//       previous line, to pass it the LoadBalancer created above.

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
        // TODO: [Assignment 1] an error occurred. Respond
        //       with an HTTP error status. You may assume
        //       the only possible error is that the file
        //       was not found.
        res.sendStatus(404);
      });
  }

  async function redirectToSheet(sheet: Sheet) {
    try {
      // TODO: [Assignment 8] Choose the Compute server using LoadBalancer.
      const response = await fetch(
        `http://${computeHost}:${computePort}/api/sheets`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(sheet),
        },
      );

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

// Assignment 7: You can remove this route instead of updating
//       it for the new services architecture. It hasn't been
//       used since Assignment 1 (server-side rendering).
/*
app.get("/app/:id", (req: Request, res: Response) => {
  //        ==== Assignment 1 ===
  // TODO: Declare the variable `id`. Initialize it to the
  //       string which occurred in place of `:id` in the URL.
  //
  const id = req.params.id as string;

  // TODO: Using `id`, get the corresponding sheet from the
  //       sheetService
  //
  const sheet = sheetService.getSheetById(id); // <- replace with your code

  // TODO: Check for sheet not found, in
  //       which case send the appropriate error status code

  if (!sheet) {
    res.sendStatus(404);
    return;
  }

  // TODO: Render the template to an HTML-formatted 'string'
  //       using 'viewSheet.ts'.
  //
  const html = viewSheet(sheet);

  // TODO: send the html string as the HTTP response
  res.send(html);
});
*/
// Start the server

//saves http server so we can add websocket support.
//app.listen() starts the server & returns its http server object.
const server = app.listen(port, () => {
  const showServerLocMsg: string = `Server listening at port ${port} at IPv4 0.0.0.0`;
  console.log(showServerLocMsg);
});

// TODO: [Assignment 4] Enable websockets on the HTTP server
// TODO: [Assignment 8] Pass LoadBalancer instead of host and port.
// Keep Increment 7 WebSockets working until Step 1 is implemented.
websockets(server, wsServer(computeHost, parseInt(computePort)));
