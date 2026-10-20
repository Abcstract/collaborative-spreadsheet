<script lang="ts">
  import { newSheet, sparseKeyOf } from "@poly-sheets/types";
  import { wsHandleChange, wsSubscribeChanges } from "./ws-client.ts";
  import { type Connection } from "./websocket.ts";
  import Cell from "./Cell.svelte";

  let sheet = $state(newSheet(10, 50));
  let error = $state("");
  const ROW_CHUNK_SIZE = 50;

  // TODO: [Assignment 3] Declare variables `rowsLoaded`
  //       and `totalRows`. Compute them from the `sheet`
  //       data. Because we need these values to change
  //       whenever the sheet data changes, you must
  //       wrap the expressions with the `$derived()` rune:
  //
  let rowsLoaded = $derived( sheet.cells.length );
  let totalRows = $derived( sheet.nrows );

  // path: /app/:id  --> ["", "app", "#######-####-..."]
  const path = location.pathname.split("/");

  let sheetId = $state(path[2])

  $effect(() => {
    const params = new URLSearchParams(location.search);
    const limit = params.get("limit") ?? String(ROW_CHUNK_SIZE);

    const url = `/api/sheets/${sheetId}?limit=${encodeURIComponent(limit)}`;
    fetch(url)
      .then((res: Response) => {
        if (res.ok) {
          return res.json();
        } else {
          throw new Error(`Sheet with id ${sheetId} failed to be fetched (${res.status}.`);

        }

      })
      .then((json: unknown) => {

    // TODO: Construct a Sheet from the JSON body.  Because
    //       class instances cannot be transferred over JSON,
    //       you need to convert all the cell data into Value
    //       objects. You may use the function `convertCellValues`
    //       (defined in the <script> below)
    //
        const { cells } = json as { cells: SerializedValue[][] };
        const cellValues = convertCellValues(cells);

        sheet = {...(json as Sheet), cells: cellValues}
      })
      .catch((err: Error) => {
         error = err.message;
       });

    // ======== Assignment 3 ========
    //
    // TODO: Modify the above `fetch` call by adding the `limit`
    //       query parameter to the `url`. Use the value of
    //       `ROW_CHUNK_SIZE` as the limit.
  });

  let wsConnection: Connection | undefined;

  // ======== Assignment 4 ========

  // TODO: write an $effect() which calls wsSubscribeChanges.
  //       Use the relevant state variables above as arguments,
  //       so the effect is re-executed if any of them change.
  //       You will need two callback functions:
  //        (1) the first should set `wsConnection` above
  //        (2) the second--let's call it 'onChange' to match what
  //              itsin ws-client.ts,
  //              should modify the referenced cell in `sheet.cells`.
  //              This callback function will take two arguments:
  //              an AbsoluteReference is the first, the second is
  //              either a Value _or_ a string. For this part of
  //              the project, you only need to deal with the case
  //              when the 2nd argument is a Value--the case when it's
  //              a string (representing a "formula") will be covered
  //              in a later increment.

  $effect(() => {
    wsSubscribeChanges(
      sheetId,
      rowsLoaded,
      wsConnection,
      (conn) => {
        wsConnection = conn;
      },
      (ref, value) => {
        if (value instanceof Value && sheet.cells[ref.row]) {
          sheet.cells[ref.row][ref.column] = value;
        }
      }
    );
  });

  // ======== Assignment 6 =========
  //
  // TODO: You need to modify the 'onChange' callback function you defined
  //       just above this line, back during Assignment 4. Right now, this
  //       callback function takes an AbsoluteRef and a second argument that
  //       can be either a Value or a string. You've already handled the
  //       Value case, which represents when the user is trying to change
  //       the value stored in a certain cell of the spreadsheet. Now add
  //       the code to handle the case where the second argument is a string,
  //       representing a situation where the user is trying to edit the _formula_
  //       being stored at a specific cell. This will involve modifying not the
  //       the 'cells' array, but the 'formulas' sparse matrix (make sure your
  //       code handles the case where 'formulas' is still set to 'undefined'!)
  //
  // TODO: define a $state variable to toggle the formulas
  //       on and off. The initial value should be false
  //
  // let showFormulas = ...

</script>

<main>
  <header>
    <h1>Poly-Sheets</h1>
    <!--
      TODO: [ Assignment 6 ] Add a labeled checkbox bound to the value of
            `showFormulas`. Write an event handler so that
            when a user changes the value, the `showFormulas`
            variable is updated to the current state of the
            checkbox.
    -->
  </header>
  <section class="sheet">
    <table class="sticky">
      <thead>
        <tr>
                  <th>X</th>
                  {#each sheet.columns as column, index}
                  <th>{index + 1}</th>
                  {/each}
        </tr>
        <tr>
                  <th>X</th>
                  {#each sheet.columns as column, index}
                  <th>{column}</th>
                  {/each}
        </tr>
      </thead>
      <tbody onchange={ (event: Event) => {
        // TODO: [Assignment 3] handle change events by calling `handleChange`
        //       (see the <script> at end of this file)
        if (wsConnection) {
          wsHandleChange(event, wsConnection, (ref, value) => {
            if (typeof value !== "string") {
              sheet.cells[ref.row][ref.column] = value;
            }
          });
        }

        // TODO: [Assignment 4] if wsConnection is set, call `wshandleChange`
        //       instead of handleChange

        // TODO: [Assignment 6] add a `class` attribute to the <tbody>
        //       to control displaying formulas. Set class="hide-formulas"
        //       if `showFormulas` is false, and class="show-formulas"
        //       if `showFormulas` is true.
      }}>
        <!--
          TODO: [Assignment 6] add a formula= property to the
                Cell component instance, like this:

                  formula={ sheet.formulas
                    ? sheet.formulas[sparseKeyOf({row: r, column: c})]
                    : "" }
        -->
          {#each sheet.cells as row, r}
            <tr>
              <th>{r + 1}</th>
              {#each row as cell, c}
                <Cell row={r} column={c}
                  value={sheet.cells[r][c]}
                  />
              {/each}
            </tr>

          {/each}
      </tbody>
    </table>
    {#if error}
      <p class="toast"> {error}</p>
    {/if}
  </section>
  <footer>
    <span>{ sheet.name }</span>
    <!-- ======== Assignment 3 ========

      TODO: Add a second <span> here, containing either

      {rowsLoaded}/{totalRows} rows loaded
          OR
      {totalRows} rows

            depending on wheter all the rows have been
            loaded or not. Hint: look at the Svelte
            docs for  {#if } ... {:else} ... {/if}

      TODO: Add a <button> inside the <span>. It
            should only be displayed if there are
            more rows waiting to be loaded. When
            the button is clicked, call the
            `loadMoreRows` function defined below

            <button onclick={ /* event handler */ }>Load more</button>
    -->

            <span>
            {#if rowsLoaded===totalRows}
            {totalRows} rows
            {:else}
            {rowsLoaded}/{totalRows} rows loaded
            {/if}
            </span>
            {#if rowsLoaded !==totalRows}
            <button onclick={ (event: Event) => {
              loadMoreRows(sheetId, sheet, ROW_CHUNK_SIZE).catch((err: Error) => {
                error = err.message;
              });
            } }>Load more</button>
            {/if}
            


  </footer>
</main>

<script module lang="ts">
  import type {
    AbsoluteReference,
    MoreRows,
    RCKey,
    Sheet,
    SerializedValue,
    Sparse
  } from "@poly-sheets/types";
  import { parseKey, PendingValue, Value } from "@poly-sheets/types";

  // Converts rows of values that were sent as JSON
  // into instances of class Value, which is how we store
  // values in memory
  function convertCellValues(cells: SerializedValue[][]): Value[][] {
    return cells.map(
      (row) => row.map(
        (v) => Value.fromJSON(v)
      ));
  }

  function loadMoreRows(
    sheetId: string,
    sheet: Sheet,
    maxRows: number
  ): Promise<MoreRows> {
    const path = `sheets/${encodeURIComponent(sheetId)}/cells`;
    const start = `start=${sheet.cells.length}`;
    const limit = `limit=${maxRows}`;

    return fetch(`/api/${path}?${start}&${limit}`)
      .then((res: Response) => {
        if (!res.ok) {
          throw new Error(`Sheet with id ${sheetId} failed to be fetched (${res.status}).`);
        }
        else {
          return res.json();
        }
      })
      .then((json: unknown) => {
        const moreRows = json as MoreRows
        const cellValues = convertCellValues(moreRows.rows);

        sheet.cells.push(...cellValues);

        return { ...moreRows, rows: cellValues };
      });
  }
  function handleChange(
    event: Event,
    sheetId: string,
    sheet: Sheet
  ): Promise<Sparse<Value>> {

// ======== Assignment 3 ========
    const input = event.target as HTMLInputElement;
    const url = `/api/sheets/${sheetId}/cells`;


    const value = Value.fromUserInput(input.value);
    const key = input.name as RCKey;
    const ref: AbsoluteReference = parseKey(key);

    const oldValue: Value = sheet.cells[ref.row][ref.column];

    const patch: Sparse<Value> = {
      [key]: value,
    } as Sparse<Value>;

    sheet.cells[ref.row][ref.column] = new PendingValue(value);

    return fetch(url, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(patch),
    })
      .then((res) => {
        if (res.ok) {
          return res.json();
        }

        throw new Error(`Cell update failed (${res.status}).`);
      })
      .then((json: unknown) => {
        const result = json as Sparse<SerializedValue>;
        const updatedValue = Value.fromJSON(result[key]);

        sheet.cells[ref.row][ref.column] = updatedValue;
        input.value = updatedValue.toString();

        return {
          [key]: updatedValue,
        } as Sparse<Value>;
      })
      .catch((err) => {
        sheet.cells[ref.row][ref.column] = oldValue;
        input.value = oldValue.toString();

        throw err;
      });
  }
</script>
