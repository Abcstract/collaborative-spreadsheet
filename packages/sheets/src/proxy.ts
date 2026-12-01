import express, { Request, Router } from "express";
// TODO: [Assignment 8] add the following import:
//
//    import { LoadBalancer } from "./lb.ts";

function createProxy(
  targetHost: string, targetPort: number
  // TODO: [Assignment 8] replace the host and port parameters
  //      with a single one, a LoadBalancer
) {

  // ======== Assignment 7 ========
  //
  // Use the following function to implement a router which
  // _proxies_ requests to another service running on
  // the targetHost and targetPort given above.
  //
  // There are three routes to implement below.

  function fetchFromTarget(req: Request): Promise<Response> {
    // TODO: [Assignment 8] Determine `targetHost` and
    //      targetPort by calling the load balancer's `chooseTarget`
    //      method
    //
    // const targetHost = ...;
    // const targetPort = ...;
    const url = `http://${targetHost}:${targetPort}${req.originalUrl}`;

    console.log("Proxy request:", url);

    return fetch(url, {
      method: req.method,
      headers: Object.entries(req.headers)
        .map(([k, v]) => [k, typeof v === "undefined" ? "" : v.toString()]),
      body: req.body
    });
  }

  const proxy = Router();

  proxy.use(express.json())

  proxy.get("/sheets/:id", (req: Request, res: express.Response) => {
    fetchFromTarget(req)
      .then((res) => {
          if (!res.ok) {
            throw new ProxyError(res.status);
          }
          return res.json();
      })
      .then((json) => res.send(json))
      .catch((err: Error) => {
        console.log(`Proxy error for ${req.originalUrl}:`, err);
        res.status(err instanceof ProxyError ? err.status : 500).send(err.message);
      });
  });

  proxy.get("/sheets/:id/cells", (req: Request, res: express.Response) => {
    return fetchFromTarget(req)
      .then((res) => {
        if (!res.ok) {
          throw new ProxyError(res.status);
        }
        return res.json();
      })
      .then((json) => res.send(json))
      .catch((err: Error) => {
        res.status(err instanceof ProxyError ? err.status : 500).send(err.message);
      });
  });

  proxy.patch("/sheets/:id/cells", (req: Request, res: express.Response) => {
    return fetchFromTarget(req)
      .then((res) => {
        if (!res.ok) {
          throw new ProxyError(res.status);
        }
        return res.json();
      })
      .then((json) => res.send(json))
      .catch((err: Error) => {
        res.status(err instanceof ProxyError ? err.status : 500).send(err.message);
      });
  });

  return proxy;
}

class ProxyError extends Error {
  status: number;

  constructor(stat: number) {
    super(`Proxy error, HTTP status = ${stat}`);
    this.status = stat;
  }
};

export default createProxy;
