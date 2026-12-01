import {
  ClientMessage,
  SerializedValue,
  ServerMessage,
  Sparse,
} from "@poly-sheets/types";
import { Connection, sendMessage } from "./websockets.ts";

import { LoadBalancer } from "./lb.ts";

function createServer(lb: LoadBalancer) {
  const subscribedRows: WeakMap<Connection, number> = new WeakMap();

  return function handler(
    msg: ClientMessage,
    source: Connection,
    peers: Connection[],
  ) {
    const sheetId = source.channel;

    //choose next compute server using round-robin
    const {host, port} = lb.chooseTarget()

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
