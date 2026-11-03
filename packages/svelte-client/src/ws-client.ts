import type {
  AbsoluteReference,
  ClientMessage,
  RCKey,
  SerializedValue,
  ServerMessage,
  Sheet,
  Sparse,
} from "@poly-sheets/types";
import { IntrinsicValue, PendingValue, Value } from "@poly-sheets/types";
import { parseKey } from "@poly-sheets/types";
import { type Connection, createConnection, sendMessage } from "./websocket.ts";

type OnChangeHandler = (
  ref: AbsoluteReference,
  valueOrFormula: Value | string,
) => void;

export function wsHandleChange(
  event: Event,
  connection: Connection,
  onChange: OnChangeHandler,
) {
  const input = event.target as HTMLInputElement;
  const value = Value.fromUserInput(input.value);
  const key = input.name as RCKey;
  const ref: AbsoluteReference = parseKey(key);

  const patch: Sparse<Value> = {
    [key]: value,
  } as Sparse<Value>;

  onChange(ref, new PendingValue(value));

  const message: ClientMessage = [
    "PATCH_CELL_DATA",
    {
      [key]: patch[key]!.toJSON(),
    } as Sparse<SerializedValue>,
  ];

  sendMessage(connection, message);
}

export function wsSubscribeChanges(
  sheetId: string,
  nrows: number,
  ws: Connection | undefined,
  onConnect: (ws: Connection) => void,
  onChange: OnChangeHandler,
) {
  // TODO: compose a `SUBSCRIBE_ROWS` message to send
  //       to the server:
  //
  const message: ClientMessage = ["SUBSCRIBE_ROWS", nrows];

  if (sheetId) {
    if (ws?.channel !== sheetId) {
      createConnection<ServerMessage>(sheetId, (msg: ServerMessage) =>
        wsHandleMessage(msg, onChange),
      ).then((conn) => {
        // TODO: use the `sendMessage` function (imported above)
        //       to send the `message` on the connection `conn
        sendMessage(conn, message);
        // TODO: invoke the callback function `onConnect`
        //       so that the connection gets saved in App.svelte
        onConnect(conn);
      });
    } else {
      // TODO: use the `sendMessage` function (imported above)
      //       to send the `message` on the connection `ws`
      sendMessage(ws, message);
    }
  }
}

function wsHandleMessage(msg: ServerMessage, onChange: OnChangeHandler) {
  switch (msg[0]) {
    case "UPDATE_VALUES": {
      const patch = msg[1];

      // Record types are easier to handle
      // as an array of entries. So we start by getting
      // the entries in the patch object
      const entries = Object.entries(patch) as [RCKey, SerializedValue][];

      entries.forEach(([key, value]) => {
        // TODO: Convert the key to a reference
        //
        const ref: AbsoluteReference = parseKey(key);
        // TODO: Use `onChange` to make the change to the sheet
        onChange(ref, Value.fromJSON(value));
      });

      break;
    }
    case "UPDATE_FORMULAS": {
      //gets the changed formulas from message
      const patch = msg[1];
      //converts the patch into entries containing cell keys and formula strings
      const entries = Object.entries(patch) as [RCKey, string][];
      //applies each formula change
      entries.forEach(([key, formula]) => {
        //converts the cell key into row and column reference
        const ref: AbsoluteReference = parseKey(key);

        onChange(ref, formula);
      });

      break;
    }
    default:
      console.log("Invalid message type:", msg[0]);
  }
}
