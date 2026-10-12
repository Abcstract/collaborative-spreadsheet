import {
  AbsoluteReference,
  MoreRows,
  RCKey,
  Sheet,
  Sparse,
  Value,
  WithId,
  parseKey,
} from "@poly-sheets/types";
import { v4 as uuidv4 } from "uuid";
import { SheetService } from "./interface.ts";

export class InMemorySheetService implements SheetService {
  storedSheets: Record<string, Sheet> = {};

  addSheet(sheet: Sheet): WithId<Sheet> {
    const id = uuidv4(); //unique string ID for new spreadhseet
    // TODO: declare a variable `stored`. Initialize it
    //       to a new object which contains all properties
    //       from `sheet`, plus an additional `id`
    //
    // const stored: WithId<Sheet> = { ... };
    //creates copy of sheet and adds generated ID
    const stored: WithId<Sheet> = { ...sheet, id };
    // TODO: add the `stored` object to the `storedSheets`
    //       map with key `id`. Then return `stored`
    this.storedSheets[id] = stored;
    //returns stored sheet in map using ID as key
    return stored;
  }
  getSheetById(id: string, maxRows?: number): Sheet | undefined {
    // TODO: [Assignment 1] get the sheet from storedSheets
    
    const fullSheet = this.storedSheets[id]; //look up spreadsheet using unique ID
    // ======== Assignment 3 =========

    //return original result if sheet dne or no row limit was requested
    if (!fullSheet || maxRows === undefined) return fullSheet;
    
    //copies only requested # of rows without modifying stored spreadsheet
    const limitedCells = fullSheet.cells.slice(0, maxRows); 
    //slice creates new array. rows are not actually deleted from stores sheets
    
    //return copy of sheet with fewer cells while keeping nrows.
    return { ...fullSheet, cells: limitedCells };
  }

  getCellsInRange(
    id: string,
    startRow: number = 0,
    maxRows?: number,
  ): MoreRows | undefined {
    // ======== Assignment 3 ========
    const sheet = this.storedSheets[id]; //looks up spreadsheet using uniqe id.

    if (!sheet) return undefined //undef if no ss exists for provided ID. 

    //calculates ending index, or leavs undef to continue through final row. 
    const endRow = maxRows === undefined ? undefined : startRow + maxRows;
    
    //copies rows beginning at startRow and ending before endRow.
    const rows: Value[][] = sheet.cells.slice(startRow, endRow);

    return { rows, start: startRow, count: rows.length };
  }

  getCellValue(id: string, ref: AbsoluteReference): Value | undefined {
    const sheet = this.storedSheets[id];
    const { row, column } = ref;

    if (
      !sheet ||
      sheet.cells.length <= row ||
      sheet.cells[row].length <= column
    )
      return undefined;

    return sheet.cells[row][column];
  }

  updateSheetValues(
    id: string,
    patch: Sparse<Value>,
  ): Sparse<Value> | undefined {
    // TODO: Declare variable `sheet` and initialize it by
    //       getting the correct sheet from storedSheets
    //
    // const sheet = ...
    //
    // TODO: If the sheet does not exist, return undefined
    //
    // if (!sheet) return sheet;

    Object.entries(patch).forEach(([key, value]) => {
      const { row, column } = parseKey(key as RCKey);
      // TODO: update the value of the cell addressed
      //       by this key
    });

    return patch;
  }
}
