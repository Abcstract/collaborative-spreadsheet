import express, { Request, Response, Router } from "express";
import { SheetService } from "sheet-svc";
import {
  RCKey,
  SerializedValue,
  Sheet,
  Sparse,
  Value,
} from "@poly-sheets/types";

// ======== Assignment 7 ========
//
// Complete the implementation of `createRouter`, which
// provides a REST API for SheetService.
//
// Note that most of these routes are identical to what
// you had implemented in `sheets/src/api.ts` prior to
// Assignment 6. You can find that version of your
// code in git and copy it here.
function createRouter(svc: SheetService) {
  const router = Router();

  router.use(express.json({ limit: "1Mb" }));

  router.post("/sheets", (req: Request, res: Response) => {
    // TODO: Complete this route to add a Sheet to the
    //   SheetService. Follow REST conventions for creating
    //   a resource using POST. You will have to convert
    //   `sheet.cells` in the Request from SerializedValue[][]
    //    to Value[][]. (See helper function at the bottom
    //    of this file.)
    //
    // We did not need this route in `sheets`, but you
    // did something similar to handle the POST request
    // for `/app` in `sheets/src/index.ts`.

    const json = req.body as object;
    const { cells } = json as { cells: SerializedValue[][] };

    // Create a Sheet object using the request data
    // and convert JSON cell values into Value objects
    const sheet: Sheet = {
      ...(json as Sheet),
      // Convert JSON cell data into Value objects
      cells: convertCellValues(cells),
    };

    // Save the new spreadsheet using SheetService
    const stored = svc.addSheet(sheet);

    // Return the saved spreadsheet with HTTP 201 (Created)
    res.status(201).json(stored);
  });

  router.get("/sheets/:id", (req: Request, res: Response) => {
    // Get the spreadsheet ID from the URL
    const id = req.params.id as string;

    // Get the optional row limit from the URL
    const limit = req.query.limit as string | undefined;

    // Retrieve the spreadsheet using SheetService
    const sheet = svc.getSheetById(
      id,
      limit === undefined ? undefined : parseInt(limit),
    );

    // Return the spreadsheet as JSON if it exists
    if (sheet) {
      res.send(sheet);
    } else {
      // Return 404 if the spreadsheet was not found
      res.status(404).send(`no spreadsheet found with ID of ${id}`);
    }
  });

  router.get("/sheets/:id/cells", (req: Request, res: Response) => {
    // Get the spreadsheet ID from the URL
    const id = req.params.id as string;

    // Get the optional starting row and row limit
    const { start, limit } = req.query as {
      start?: string;
      limit?: string;
    };

    // Start at row 0 if no starting row is provided
    const startRow = start === undefined ? 0 : parseInt(start);

    // Load all remaining rows if no limit is provided
    const maxRows = limit === undefined ? undefined : parseInt(limit);

    // Retrieve the requested rows from SheetService
    const moreRows = svc.getCellsInRange(id, startRow, maxRows);

    // Return 404 if the spreadsheet doesn't exist
    if (moreRows === undefined) {
      res.status(404).send(`no spreadsheet with ID of ${id}`);
    } else {
      // Return the requested rows as JSON
      res.send(moreRows);
    }
  });
  router.patch("/sheets/:id/cells", (req: Request, res: Response) => {
    // Get the spreadsheet ID from the URL
    const id = req.params.id as string;

    // Get the updated cell data from the request body
    const body = req.body as Sparse<SerializedValue>;

    // Create an empty object to store converted cell values
    const patch: Sparse<Value> = {};

    // Convert each JSON cell value into a Value object
    Object.entries(body).forEach(([key, value]) => {
      patch[key as RCKey] = Value.fromJSON(value);
    });

    // Update the spreadsheet cells using SheetService
    const result = svc.updateSheetValues(id, patch);

    // Return 404 if the spreadsheet was not found
    if (!result) {
      res.status(404).send(`no spreadsheet found with ID of ${id}`);
      return;
    }

    // Return the updated cell values as JSON
    res.send(result);
  });

  return router;
}

// helper function

function convertCellValues(cells: SerializedValue[][]): Value[][] {
  return cells.map((row) => row.map((v) => Value.fromJSON(v)));
}

export default createRouter;
