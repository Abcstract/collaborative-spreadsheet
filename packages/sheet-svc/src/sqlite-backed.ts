import {
  AbsoluteReference,
  IntrinsicValue,
  MoreRows,
  RCKey,
  Sheet,
  Sparse,
  Value,
  WithId,
  parseKey,
} from "@poly-sheets/types";
import { v4 as uuidv4 } from "uuid";
import { DatabaseSync } from "node:sqlite";
import { DBTransaction } from "./sqlite-transaction.ts";
import { SheetService } from "./interface.ts";
("");

const dbName = process.env.DB_NAME || "poly-sheets";
const db = new DatabaseSync(`${dbName}.db`);
db.exec("PRAGMA journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS sheets (
  id UUID PRIMARY KEY NOT NULL,
  name VARCHAR NOT NULL,
  nrows INT NOT NULL
)
  `);

db.exec(`
  CREATE TABLE IF NOT EXISTS columns (
  id UUID NOT NULL,
  column INT NOT NULL,
  name VARCHAR NOT NULL,
  PRIMARY KEY (id, column)
)
  `);

db.exec(`
  CREATE TABLE IF NOT EXISTS cells (
  id UUID NOT NULL,
  row INT NOT NULL,
  column INT NOT NULL,
  strval VARCHAR,
  numval REAL,
  PRIMARY KEY (id, row, column)
)
  `);

const addSheet = db.prepare(`
  INSERT INTO sheets (id, name, nrows)
  VALUES (?, ?, ?)
`);

const addColumn = db.prepare(`
  INSERT INTO columns (id, "column", name)
  VALUES (?, ?, ?)
`);

const selectSheet = db.prepare(`
  SELECT id, name, nrows
  FROM sheets
  WHERE id = ?
`);

const selectColumns = db.prepare(`
  SELECT "column", name
  FROM columns
  WHERE id = ?
  ORDER BY "column"
`);

const countColumns = db.prepare(`
  SELECT COUNT(*) AS ncolumns
  FROM columns
  WHERE id = ?
`);

const selectOneValue = db.prepare(`
  SELECT strval, numval
  FROM cells
  WHERE id = ?
    AND "row" = ?
    AND "column" = ?
`);

const selectValues = db.prepare(`
  SELECT "row", "column", strval, numval
  FROM cells
  WHERE id = ?
    AND "row" >= ?
    AND "row" < ?
`);

const updateValue = db.prepare(`
  INSERT INTO cells (id, "row", "column", strval, numval)
  VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(id, "row", "column")
  DO UPDATE SET
    strval = excluded.strval,
    numval = excluded.numval
`);

export class SQLiteSheetService implements SheetService {
  // Add a sheet to the collection, and assign an id
  addSheet(sheet: Sheet): WithId<Sheet> {
    const id = uuidv4();
    const stored = { id, ...sheet };

    const createSheet: DBTransaction = new DBTransaction(db, () => {
      //saves spreadsheet ID,name, and total # of rows
      addSheet.run(id, sheet.name, sheet.nrows);

      //goes through each column name and its position
      sheet.columns.forEach((name, column) => {
        //saves column under this spreadsheets ID/
        addColumn.run(id, column, name);
      });

      //goes through each row od spreadsheet cells
      sheet.cells.forEach((cells, row) => {
        cells.forEach((value, column) => {
          //goes thru each value and its column position
          //skips empty cells bc they do not need database entry
          if (value.isEmpty()) return;

          //stores text here when value not number
          const strval = !value.isNumber() ? value.toString() : null;

          //stores number here, leaving other value field null
          const numval = value.isNumber() ? value.toNumber() : null;

          //saves the cell using prepared statements parameter order.
          updateValue.run(id, row, column, strval, numval);
        });
      });
    });

    createSheet.run();

    return stored;
  }

  // Return the sheet from the collection with the given id.
  // A maximum of `maxRows` rows of data are included.
  getSheetById(id: string, maxRows?: number): Sheet | undefined {
    //finds spreadhseets saved info using its ID. If no matching spreadsheet exists, it returns undefined.
    // The rest of the method adds the columns and cells to build the complete Sheet.
    const sheet = selectSheet.get(id) as
      | { id: string; name: string; nrows: number }
      | undefined;

    if (!sheet) return undefined;

    //gets this spreadhseets column names in column order
    const columns = selectColumns.all(id) as { name: string }[];

    const { rows } = this.getCellsInRange(id, 0, maxRows) || {};

    return {
      ...sheet,
      columns: columns.map((c: { name: string }) => c.name),
      cells: rows || [],
    };
  }

  // Return rows of data, starting at `startRow`, and
  // including at last `maxRows`
  getCellsInRange(
    id: string,
    startRow: number = 0,
    maxRows?: number,
  ): MoreRows | undefined {
    //gets sheets saved information, or undefined if dne
    const sheet = selectSheet.get(id) as
      | { id: string; name: string; nrows: number }
      | undefined;

    if (!sheet) return undefined;

    //coutns columns so each returned row has correct width
    const { ncolumns } = countColumns.get(id) as { ncolumns: number };

    //stops at requested row limit or the end of the spreadsheet
    const end =
      maxRows === undefined
        ? sheet.nrows
        : Math.min(sheet.nrows, startRow + maxRows);
    const rows: Value[][] = Array.from({ length: end - startRow }, () =>
      Array.from({ length: ncolumns }, () => new IntrinsicValue()),
    );

    // gets stored cell values within the requested row change.
    const values = selectValues.all(id, startRow, end) as {
      row: number; //cells row in full spreadsheet
      column: number; //cells column position
      strval: string | null; //text value, if present
      numval: number | null; //numeric value, if present
    }[];

    values.forEach(({ row, column, strval, numval }) => {
      const v =
        typeof strval === "string"
          ? strval
          : typeof numval === "number"
            ? numval
            : null;
      if (v !== null) {
        rows[row - startRow][column] = new IntrinsicValue(v);
      }
    });

    return { rows, start: startRow, count: rows.length };
  }

  // Get one value from a sheet
  getCellValue(id: string, ref: AbsoluteReference): Value | undefined {
    const { row, column } = ref;

  //gets the cells stored text or number using its sheet ID and position
    const value = selectOneValue.get(id, row, column) as
    | { strval: string | null; numval: number | null}
    | undefined;

    if (typeof value === "undefined") return value;
    const { strval, numval } = value;
    return new IntrinsicValue(
      typeof strval === "string"
        ? strval
        : typeof numval === "number"
          ? numval
          : null,
    );
  }

  // Modify values in sheet, as indicated in the `patch`
  updateSheetValues(
    id: string,
    patch: Sparse<Value>,
  ): Sparse<Value> | undefined {
    
    //checks whether spreadsheet exists before changing its cells
    const sheet = selectSheet.get(id);

    //returns undefined so the API can report a missing spreadsheet
    if (!sheet) return undefined;

    Object.entries(patch).forEach(([key, value]) => {
      const ref = parseKey(key as RCKey);
      const strval = !value.isNumber() ? value.toString() : null;
      const numval = value.isNumber() ? value.toNumber() : null;

      //inserts or updates cell using its position and converted value
      updateValue.run(id, ref.row, ref.column, strval, numval);
    });

    return patch;
  }
}
