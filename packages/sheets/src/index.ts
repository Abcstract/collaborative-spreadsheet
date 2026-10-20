import express, { Request, Response } from "express";
import path from "node:path";
import fs from "node:fs/promises";
import { Sheet, WithId, newSheet } from "@poly-sheets/types";
// TODO: [Assignment 5] replace the following with
//       SQLiteSheetService
import { InMemorySheetService } from "sheet-svc";
// TODO: [Assignment 6] Add `FormulaSheetService` to the
//       above import from `sheet-svc`

// TODO [Assignment 6] import `DAGComputeService` from
//       `compute-svc`

import { readCSV } from "./csv.ts";
import { viewSheet } from "./viewSheet.ts";

import createRouter from "./api.ts";

// TODO: [Assignment 4]
import websockets from "./websockets.ts"; //adds websocket support

import wsServer from "./ws-server.ts"; //creates servers message handler

const port = process.env.PORT || 3000;
const useSPA = !!process.env.STATIC;
const publicDir = path.resolve("public");
const staticDir = path.resolve(process.env.STATIC || "public");
const templateDir = path.resolve(process.env.TEMPLATES || "public/templates");

const app = express();
// TODO: [Assignment 5] replace the following with
//       SQLiteSheetService
const sheetService = new InMemorySheetService();

// TODO: [Assignment 6] redefine `sheetService` above
//       by using `new FormulaSheetService`. This class
//       requires that you pass the SQLiteSheetService
//       to its constructor.

// TODO: [Assignment 6] define `computeService` by using
//       `new DAGComputeService`, and passing it
//       the `sheetService` (above) to the constructor
//
// const computeService = ...

app.use(express.static(staticDir, useSPA ? { index: false } : {}));
app.use(express.urlencoded()); // for parsing application/x-www-form-urlencoded

const router = createRouter(sheetService);

app.use("/api", router);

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
  } else {
    readCSV(template as string, templateDir)
      .then((sheet) => {
        // TODO: [Assignment 1] save the sheet and redirect,
        //       as you did above
        const stored = sheetService.addSheet(sheet);
        redirectToSheet(stored);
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
  }
});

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
//server is the HTTP server we just saved. wsServer(sheetService) creates the message handler using the same spreadhseet data as API.
websockets(server, wsServer(sheetService));
