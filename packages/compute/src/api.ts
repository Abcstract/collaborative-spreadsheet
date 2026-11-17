import express, { Request, Response, Router } from "express";
import { ComputeService } from "compute-svc";
import { SheetCache } from "./sheet-cache";
import {
  SerializedValue,
  Sheet,
  Sparse,
  Value,
  RCKey,
  WithId,
  parseKey,
  MoreRows,
} from "@poly-sheets/types";

export default function createRouter(
  compSvc: ComputeService,
  sheetCache: SheetCache,
) {
  const router = Router();

  router.use(express.json({ limit: "1Mb" }));

  // ======= Assignment 7 ========
  //
  // The compute service provides four endpoints, three of
  // which you implemented in `sheets` in Assignments 2-6.
  // Instead, `sheets` will now proxy those requests
  // to the compute service.
  //
  // So you should reference the code you wrote in
  // `packages/sheets/src/api.ts`. There are two
  // differences that you will need to address:
  //
  // 1. all the SheetService operations are now asynchronous
  // 2. the computed values are cached in the `sheetCache`
  //
  // Since computing formulas should always be followed
  // by storing the results in the cache, there is a helper
  // function, `updateComputedValues` provided at the bottom
  // of this file

  router.post("/sheets", (req: Request, res: Response) => {
    const sheet = req.body as Sheet;

    console.log("POST /sheets");

    sheetCache
      .addSheetRemote(sheet)
      .then((sheet) => {
        // Calculate the sheet's formulas and store results in the cache
        updateComputedValues(sheet.id, sheet.formulas);
        res.status(201).send(sheet);
      })
      .catch((err: Error | string) => {
        console.log("Error: ", err);
        res.status(500).send(err);
      });
  });

  router.get("/sheets/:id", (req: Request, res: Response) => {
    const id = req.params.id;
    const sheetId = typeof id === "string" ? id : id[0];
    const limit = req.query["limit"];
    const maxRows = typeof limit === "string" ? parseInt(limit) : undefined;

    console.log(`GET /sheets/${sheetId}`);

    sheetCache
      .getSheetByIdRemote(sheetId)
      .then((fullSheet) => {
        // Calculate the sheet's formulas and cache the results
        updateComputedValues(sheetId, fullSheet.formulas);
        // Create a sheet using the data retrieved from the cache
        const sheet: Sheet = {
          ...fullSheet,

          // Return only the requested number of rows, if a limit exists
          cells:
            maxRows === undefined
              ? fullSheet.cells
              : fullSheet.cells.slice(0, maxRows),
        };

        res.send(sheet);
      })
      .catch((err: Error | string) => {
        if (err === "Not Found") res.status(404).send();
        else res.status(500).send(err);
      });
  });

  router.get("/sheets/:id/cells", (req: Request, res: Response) => {
    const id = req.params.id;
    const sheetId = typeof id === "string" ? id : id[0];
    const { limit, start } = req.query;
    const startRow = typeof start === "string" ? parseInt(start) : 0;
    const maxRows = typeof limit === "string" ? parseInt(limit) : undefined;

    sheetCache
      .getSheetByIdRemote(sheetId)
      .then((sheet) => {
        // Calculate formulas and store updated values in the cache
        updateComputedValues(sheetId, sheet.formulas);

        // Get the requested rows from the cached spreadsheet
        const rows: Value[][] = sheet.cells.slice(
          startRow,
          maxRows === undefined ? undefined : startRow + maxRows,
        );

        // Get only the formulas belonging to the requested rows
        const formulas = Object.fromEntries(
          Object.entries(sheet.formulas ?? {}).filter(([key]) => {
            const ref = parseKey(key as RCKey);

            return ref.row >= startRow && ref.row < startRow + rows.length;
          }),
        ) as Sparse<string>;

        // Return the rows and their formulas to the client
        res.send({
          rows,
          start: startRow,
          count: rows.length,
          formulas,
        });
      })
      .catch((err: Error | string) => {
        if (err === "Not Found") res.status(404).send();
        else res.status(500).send(err);
      });
  });

  router.patch("/sheets/:id/cells", (req: Request, res: Response) => {
    const id = req.params.id;
    const sheetId = typeof id === "string" ? id : id[0];
    const patch = req.body as Sparse<SerializedValue>;

    console.log(`PATCH /sheets/${sheetId}/cells`, patch);

    sheetCache
      .updateSheetValuesRemote(sheetId, patch)
      .then((changes) => {
        const values = "values" in changes ? changes.values : changes;
        const formulas = "formulas" in changes ? changes.formulas : {};

        // Recalculate formulas affected by the changed cell values
        const recalculated = compSvc.updateValues(sheetId, values);

        // Store the recalculated values in the cache
        sheetCache.updateSheetValues(sheetId, recalculated);

        // Calculate changed formulas and cache their results
        const computed = updateComputedValues(sheetId, formulas);

        // Send all updated values and formulas back to the client
        res.send({
          values: {
            ...values,
            ...recalculated,
            ...computed,
          },
          formulas,
        });
      })
      .catch((err: Error | string) => {
        console.log("Error:", err);
        if (err === "Not Found") res.status(404).send();
        else res.status(500).send(err);
      });
  });

  return router;

  function updateComputedValues(
    id: string,
    formulas?: Sparse<string>,
  ): Sparse<Value> {
    if (!formulas) return {};

    const computed = compSvc.updateFormulas(id, formulas);
    sheetCache.updateSheetValues(id, computed);

    return computed;
  }
}
