import express, { Request, Response } from "express";
import path from "node:path";
import fs from "node:fs/promises";
import { Sheet, WithId, newSheet } from "@poly-sheets/types";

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

const port = process.env.PORT || 3000;

const host = process.env.APP_IP || "0.0.0.0";
const computeHost = process.env.COMPUTE_IP || host;
const computePort = process.env.COMPUTE_PORT || "3002";

const useSPA = !!process.env.STATIC;
const publicDir = path.resolve("public");
const staticDir = path.resolve(process.env.STATIC || "public");
const templateDir = path.resolve(process.env.TEMPLATES || "public/templates");

const app = express();

//creates SQLite service used by botht he http api and webssockets
const sheetService = new FormulaSheetService(new SQLiteSheetService());

const computeService = new DAGComputeService(sheetService);

// TODO: [Assignment 7] remove or comment out the above
//       definitions for sheetService and computeService

app.use(express.static(staticDir, useSPA ? { index: false } : {}));
app.use(express.urlencoded()); // for parsing application/x-www-form-urlencoded

const router = createRouter(sheetService, computeService);

app.use("/api", router);

// TODO: [Assignment 7] Replace the above app.use with the following
//       line to proxy those to the compute service
//
// app.use("/api", apiProxy(computeHost, parseInt(computePort)));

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

    // TODO: [Assignment 1] save the sheet in the sheetService
    //       and pass then result to redirectToSheet
    //
    const stored = sheetService.addSheet(sheet);
    redirectToSheet(stored);

    // TODO: [Assignment 7] Remove the code above that stores
    // the sheet locally. Instead, call:
    // redirectToSheet(sheet);
  } else {
    readCSV(template as string, templateDir)
      .then((sheet) => {
        // TODO: [Assignment 1] save the sheet and redirect,
        //       as you did above
        const stored = sheetService.addSheet(sheet);
        redirectToSheet(stored);

        // TODO: [Assignment 7] Replace the above code with:
        // redirectToSheet(sheet);
      })
      .catch((err: Error) => {
        // TODO: [Assignment 1] an error occurred. Respond
        //       with an HTTP error status. You may assume
        //       the only possible error is that the file
        //       was not found.
        res.sendStatus(404);
      });
  }

  function redirectToSheet(sheet: WithId<Sheet>) {
    res.redirect(`/app/${sheet.id}`);

    // TODO: [Assignment 7]
    // Change this function to accept Sheet instead of WithId<Sheet>.
    // Use fetch() to POST the sheet to the Compute service
    // at /api/sheets.
    // Read the returned id and redirect to /app/:id.
  }
});

// Assignment 7: You can remove this route instead of updating
//       it for the new services architecture. It hasn't been
//       used since Assignment 1 (server-side rendering).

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

// Start the server

//saves http server so we can add websocket support.
//app.listen() starts the server & returns its http server object.
const server = app.listen(port, () => {
  const showServerLocMsg: string = `Server listening at port ${port} at IPv4 0.0.0.0`;
  console.log(showServerLocMsg);
});

// TODO: [Assignment 4] Enable websockets on the HTTP server
// WebSocket server from Increment 6
websockets(server, wsServer(sheetService, computeService));

// TODO: [Assignment 7]
// Update wsServer to use the Compute Host's IP and port
// instead of sheetService and computeService.
// See ws-server.ts for the required changes.
