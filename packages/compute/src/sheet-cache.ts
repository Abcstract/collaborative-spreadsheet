import {
  PendingValue,
  RCKey,
  SerializedValue,
  Sheet,
  Sparse,
  Value,
  WithId,
} from "@poly-sheets/types";
import { InMemorySheetService } from "sheet-svc";

// TODO: [Assignment 8] import CacheManager class
import { CacheManager } from "./cache-manager.ts";

// SheetCache is used to maintain cached sheets
// in the memory of the compute service. The
// persistent storage of the sheets is provided by
// a remote storage service, only accessible via
// asynchronous REST requests. Once a sheet is
// in the cache, it can be operated on using the
// `interface SheetService` methods, which are
// inherited through `InMemorySheetService`.

export class SheetCache extends InMemorySheetService {
  // The URL of the sheets collection on the remote
  // storage service.
  baseUrl: string;

  // TODO: [Assignment 8] uncomment here to declare a
  //         CacheManager for the SheetCache
  manager: CacheManager | null;

  constructor(host: string, port: number) {
    super();
    this.baseUrl = `http://${host}:${port}/api/sheets`;
  }

  // add a CacheManager to an already constructed SheetCache
  addManager(manager: CacheManager) {
    this.manager = manager;
  }

  // Loads the cache with a new sheet. Used to store
  // the responses from the remote storage service
  loadCache(id: string, sheet: Sheet) {
    this.storedSheets[id] = sheet;

    // TODO: [Assignment 8] call `subscribeSheet` on
    //        the cache manager (if not null)
  }

  // ======== Assignment 8 ========
  //
  // Whenever SheetCache is updated, we also need to notify
  // the other SheetCaches in other compute instances that
  // the value has changed. So you need to override the definition
  // of `updateSheetValues` . Likewise, we will define
  // `updateSheetFormulas` to make sure the formulas are updated
  // in all caches.
  //

  updateSheetValues(
    id: string,
    patch: Sparse<Value>,
  ): Sparse<Value> | undefined {
    // TODO: [Assignment 8] call `updateRemoteValues`
    //        on the cache manager (if not null).  This will make sure
    //        all the other caches are in sync with this one
    //
    // this.manager...

    return this.updateLocalValues(id, patch);
  }

  updateSheetFormulas(id: string, patch: Sparse<string>) {
    // TODO: [Assignment 8] call `updateRemoteFormulas`
    //        on the cache manager (if not null).  This will make sure
    //        all the other caches are in sync with this one
    //
    // this.manager...

    return this.updateLocalFormulas(id, patch);
  }

  // ======== Assignment 8 ========
  //
  // We are extending SheetService, and will soon override the
  // definition of `updateSheetValues` to also send messages to
  // the other caches. But we still need access to functions
  // which only affect the local caches. So you will need to
  // define two new methods. (We called these methods above)
  //
  // - updateLocalValues
  // - updateLocalFormulas

  updateLocalValues(
    id: string,
    values: Sparse<Value>,
  ): Sparse<Value> | undefined {
    // Update only this instance's cache.
    return super.updateSheetValues(id, values);
  }

  updateLocalFormulas(id: string, formulas: Sparse<string>) {
    const sheet = this.getSheetById(id);
    if (sheet) {
      if (!sheet.formulas) sheet.formulas = {};

      // TODO: [Assignment 8] Add each of the formulas to
      //        `sheets.formulas`. (Hint: you've written this
      //        code already in `updatesheetValuesRemote` below.
      //        Find that code and move it here.)
    }

    // TODO: [Assignment 8] create a Sparse<Value> with all cells
    //        that now have formulas, setting the value to pending.
    //        (Hint: find your code in `updateValuesRemote` and
    //         move it here.)
    const pendingValues: Sparse<Value> = {}; // <- your code here

    // TODO: [Assignment 8] Call `this.updateLocalValues`
    //        to set the values to pending where there are
    //        new formulas, (Hint, again move the code from below.)

    return formulas;
  }

  // ======== Assignment 7 ========
  //
  // Add asynchronous versions of addSheetById, and
  // updateSheetValues, which make REST requests to
  // the storage service and cache the results. It is
  // very important to make sure the SheetCache data
  // (what is accessed through `this`) remains in
  // sync with what's in the database (accessed through
  // REST).

  async addSheetRemote(sheet: Sheet): Promise<WithId<Sheet>> {
    const url = this.baseUrl;
    const method = "POST";
    const headers = {
      "Content-Type": "application/json",
    };
    const body = JSON.stringify(sheet);

    return fetch(url, { method, headers, body })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Storage request failed: ${res.status}`);
        }

        return res.json();
      })
      .then((json: object) => {
        const { cells, id } = json as {
          cells: SerializedValue[][];
          id: string;
        };

        const sheet: WithId<Sheet> = {
          ...(json as WithId<Sheet>),
          id,
          cells: convertCellValues(cells),
        };

        this.loadCache(id, sheet);

        // return the sheet to resolve the Promise
        return sheet;
      });
  }

  async getSheetByIdRemote(id: string): Promise<Sheet> {
    const cached = this.storedSheets[id];

    if (cached) {
      return Promise.resolve(cached);
    }

    const url = `${this.baseUrl}/${id}`;

    return fetch(url)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Storage request failed: ${res.status}`);
        }

        return res.json();
      })
      .then((json: unknown) => {
        const { cells } = json as { cells: SerializedValue[][] };

        const sheet: Sheet = {
          ...(json as Sheet),
          cells: convertCellValues(cells),
        };

        this.loadCache(id, sheet);

        // return the sheet to resolve the Promise
        return sheet;
      });
  }

  async updateSheetValuesRemote(
    id: string,
    patch: Sparse<SerializedValue>,
  ): Promise<
    Sparse<Value> | { values: Sparse<Value>; formulas: Sparse<string> }
  > {
    // We can't cache partial sheets, so start by ensuring
    // the whole sheet is in the cache. Since that may
    // require making a REST request, we need to
    // `await` the result.
    const sheet = await this.getSheetByIdRemote(id);

    const url = `${this.baseUrl}/${id}/cells`;
    const method = "PATCH";
    const headers = {
      "Content-Type": "application/json",
    };
    const body = JSON.stringify(patch);

    return fetch(url, { method, headers, body })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Storage request failed: ${res.status}`);
        }

        return res.json();
      })
      .then((json: object) => {
        const changes = json as
          | Sparse<SerializedValue>
          | { values: Sparse<SerializedValue>; formulas: Sparse<string> };

        const hasFormulas = "formulas" in changes;

        let serializedValues: Sparse<SerializedValue> = hasFormulas
          ? changes.values
          : changes;

        const formulas: Sparse<string> = hasFormulas ? changes.formulas : {};

        const values: Sparse<Value> = {};

        Object.entries(serializedValues).forEach(([key, value]) => {
          values[key as RCKey] = Value.fromJSON(value);
        });

        this.updateSheetValues(id, values);

        if (Object.keys(formulas).length > 0) {
          if (!sheet.formulas) sheet.formulas = {} as Sparse<string>;
          // TODO: [Assignment 8] Move formula updates into
          // updateLocalFormulas and synchronize through CacheManager.
          Object.assign(sheet.formulas, formulas);
        }

        // Remove formulas which have changed to values
        Object.keys(values).forEach((key) => {
          const cellKey = key as RCKey;

          if (sheet.formulas && cellKey in sheet.formulas) {
            delete sheet.formulas[cellKey];
          }
        });

        // A Sparse<Value> with all cells that have formulas
        const pendingValues: Sparse<Value> = Object.fromEntries(
          Object.keys(formulas).map((key) => [key, new PendingValue()]),
        );

        // TODO: [Assignment 8] Move pending-value updates into
        // updateLocalFormulas when integrating CacheManager.
        this.updateSheetValues(id, pendingValues);

        // TODO: [Assignment 8] Remove the above call and the definition of
        //      `pendingValues` if you haven't already. They are now done in
        //      `updateLocalFormulas`

        // Resolve the promise with the new values and formulas
        if (hasFormulas) {
          return { values, formulas };
        } else {
          return values;
        }
      });
  }
}

// helper functions

function convertCellValues(cells: SerializedValue[][]): Value[][] {
  return cells.map((row) => row.map((v) => Value.fromJSON(v)));
}
