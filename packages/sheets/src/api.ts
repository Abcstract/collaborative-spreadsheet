import express, { Request, Response, Router } from "express";
import { SheetService } from "sheet-svc";
import {
  RCKey,
  SerializedValue,
  Sparse,
  Value,
  parseKey,
} from "@poly-sheets/types";

import { ComputeService } from "compute-svc";

function createRouter(
  svc: SheetService,
  //recieves the compute service created in index.ts
  computeService: ComputeService,
): Router {
  const router = Router();

  router.use(
    express.json({ type: ["application/*+json", "application/json"] }),
  );

  router.get("/sheets/:id", (req: Request, res: Response) => {
    // ======== Assignment 2 ========

    //increment 3 change. reads optional row limit from url
    const limit = req.query.limit as string | undefined;

    const id = req.params.id as string; //get spreadsheet Id from :id part of url

    //increment 3 change. retrieves sheet with requested row limit, or all rows
    const sheet = svc.getSheetById(
      id,
      limit === undefined ? undefined : parseInt(limit),
    );

    //checks whether spreadsheet was found
    if (sheet) {
      //checks whether sheet contains forumals to calculate
      if (sheet.formulas) {
        //calculates formulas and any formulas that depend on them
        const values = computeService.updateFormulas(id, sheet.formulas);
        //places the calculated values into cells being returned
        updateCells(sheet.cells, values);
      }
      //sends sheet, including formulas and calculated values, as JSON.
      res.send(sheet);
    } else {
      //reports that requested formulas and calculated values, as json.
      res.status(404).send(`no spreadsheet found with ID of ${id}`);
    }

    // ======== Assignment 6 ========

    // TODO: before sending the sheet back to the client,
    //       check if there is anything in `sheet.formulas`.
    //       If so, call the `updateFormulas` method on
    //       the ComputeService. This will return a `Sparse<Value>`
    //       with any values which the compute service computed.
    //       Use the `updateCells()` helper function (defined at
    //       the bottom of this file) to update `sheet.cells`.
    //       Then the sheet can be sent back to the client
  });

  router.get("/sheets/:id/cells", (req: Request, res: Response) => {
    // ======== Assignment 3 ========
    const id = req.params.id as string; //gets spreadsheet id from url

    //reads optional starting row and row limit from url
    const { start, limit } = req.query as {
      start?: string;
      limit?: string;
    };
    //starts at row 0 if start omitted; if not convert to number
    const startRow = start === undefined ? 0 : parseInt(start);

    //loads all remaining rows if limit ommited; if not convert to number
    const maxRows = limit === undefined ? undefined : parseInt(limit);

    //gets requested rows and range info from server
    const moreRows = svc.getCellsInRange(id, startRow, maxRows);

    if (moreRows === undefined) {
      //sends http 404 if spreadhseet DNE
      res.status(404).send(`no spreadsheet with ID of ${id}`);
    } else {
      //checks for forumals in the requested rows
      if (moreRows.formulas) {
        //calculates the formulas and any dependent values
        const values = computeService.updateFormulas(id, moreRows.formulas);
        //updates returned cells using their starting row as the offset.
        updateCells(moreRows.rows, values, moreRows.start);
      }
      res.send(moreRows); //sends requested rows, formulas, and range info as JSON
    }
  });

  router.patch("/sheets/:id/cells", (req: Request, res: Response) => {
    const id = req.params.id as string;

    const body = req.body as Sparse<SerializedValue>;
    const patch: Sparse<Value> = {};

    Object.entries(body).forEach(([key, value]) => {
      patch[key as RCKey] = Value.fromJSON(value);
    });

    const result = svc.updateSheetValues(id, patch);

    if (!result) {
      res.status(404).send(`no spreadsheet found with ID of ${id}`);
      return;
    }
    //gets changed values, whether result also contains formulas or not.
    let values = "values" in result ? result.values : result;
    //recalculates forumals that depend on changed values
    const recalculated = computeService.updateValues(id, values);
    ///combines original changes with the recalculated values
    values = { ...values, ...recalculated };
    //gets any formulas included in update
    const formulas = "formulas" in result ? result.formulas : undefined;

    //handles updates that include formulas
    if (formulas) {
      //calculates updated formulas and any formulas depending on them
      const computed = computeService.updateFormulas(id, formulas);
      //adds calculated results to the values being returned
      values = { ...values, ...computed };
      //sends both formulas and updated values
      res.send({ formulas, values });
    } else {
      res.send(values); //sends updated values when no formulas were included
    }

    // ======== Assignment 3 ========
    // TODO: Get the `id` parameter from the Request
    //
    // const id = ...
    // TODO: Call the `updateSheetValues` service method
    //       passing it the sparse data that was in the
    //       body of the Request. You will need to convert
    //       any SerializedValues (in JSON) into Values (in memory).
    //       Save the result so we can check it later.
    //
    // const result = ...
    // TODO: If there was an error (`result` is undefined)
    //       send an error response. Otherwise, send the
    //       `result` object as JSON in the body of the reponse
    // ======== Assignment 6 ========
    // If the updateSheetValues finds any formulas in the patch,
    // it separates the formulas from the values and returns an
    // object of type:
    //
    //    { values: Sparse<Value>, formulas: Sparse<string> }
    //
    // When this happens, you will still send the entire result
    // to the client, but you will need to call different methods
    // of ComputeService first, with the separate values and formulas
    // TODO: Check `result` and get just the `values`, not the
    //       formulas. (We will handle the formulas later.)
    //
    // let values = "values" in result ? result.values : result;
    // TODO: Before sending the results back to the client, you
    //       need to have ComputeService recompute any formulas
    //       which depend on these changed values. The `updateValues`
    //       method in ComputeService does all the dependency
    //       checking, but you need to pass it the set of values
    //       from the patch. `updateValues` returns all
    //       values of formulas that were recalculated. Merge
    //       the recalculated values into `values`.
    // TODO: Now check for formulas, and if there are any,
    //       call `updateFormulas` as you did in the GET
    //       endpoints above. This will return still more
    //       updated values, which you will also need to merge
    //       into values.
    //
    // let formulas = "formulas" in result ? result.formulas : undefined;
    //
    // if ( formulas ) {
    //    const { formulas } = results;
    //    /* call `updateFormulas` and merge the resulting
    //       values into `values`
    //    */
    //    res.send({ formulas, values });
    // } else {
    //    res.send(values);
    // }
  });

  return router;
}

// helper function

function updateCells(
  cells: Value[][],
  values: Sparse<Value>,
  rowOffset: number = 0,
) {
  Object.entries(values).forEach(([key, value]) => {
    const { row, column } = parseKey(key as RCKey);
    cells[row - rowOffset][column] = value;
  });
}

export default createRouter;
