import {
  ClientMessage,
  SerializedValue,
  ServerMessage,
  Sparse,
} from "@poly-sheets/types";
import { Connection, sendMessage } from "./websockets.ts";

// TODO: [Assignment 8] Import LoadBalancer and use it instead of host and port.
// import { LoadBalancer } from "./lb.ts";

// Keep the Increment 7 Compute connection until Step 1 is implemented.
function createServer(host: string, port: number) {
  const subscribedRows: WeakMap<Connection, number> = new WeakMap();

  return function handler(
    msg: ClientMessage,
    source: Connection,
    peers: Connection[],
  ) {
    const sheetId = source.channel;

    // ========= Assignment 8 ========
    // TODO: get the host and port to use for the next request by calling
    //        `lb.chooseTarget()`
    //
    // const {host, port} = ...

    switch (msg[0]) {
      case "PATCH_CELL_DATA": {
        fetch(
          `http://${host}:${port}/api/sheets/${encodeURIComponent(sheetId)}/cells`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(msg[1]),
          },
        )
          .then((response) => {
            if (!response.ok) {
              throw new Error(`Compute request failed: ${response.status}`);
            }
            return response.json();
          })
          .then(
            (
              changes:
                | Sparse<SerializedValue>
                | {
                    values: Sparse<SerializedValue>;
                    formulas: Sparse<string>;
                  },
            ) => {
              const values = "values" in changes ? changes.values : changes;
              sendMessage<ServerMessage>(
                ["UPDATE_VALUES", values],
                source,
                ...peers,
              );
              if ("formulas" in changes) {
                sendMessage<ServerMessage>(
                  ["UPDATE_FORMULAS", changes.formulas],
                  source,
                  ...peers,
                );
              }
            },
          )
          .catch((err) => console.log(err));

        break;
      }
      case "SUBSCRIBE_ROWS": {
        const nrows = msg[1];
        subscribedRows.set(source, nrows);
        break;
      }
      default:
        const invalidType: never = msg[0];
        console.log("Invalid message type:", invalidType);
    }
  };
}

export default createServer;
