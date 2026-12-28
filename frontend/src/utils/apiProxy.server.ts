import {
  type IncomingHttpHeaders,
  type IncomingMessage,
  request as httpRequest,
  type ServerResponse,
} from "node:http";
import { request as httpsRequest } from "node:https";

// Meaningful for one connection only. Node also throws on a Trailer header
// that comes with a message that is not chunked.
const CONNECTION_HEADERS = [
  "connection",
  "expect",
  "keep-alive",
  "proxy-connection",
  "te",
  "trailer",
  "upgrade",
];

const forwardedHeaders = (headers: IncomingHttpHeaders) => {
  const dropped = new Set([
    ...CONNECTION_HEADERS,
    ...(headers.connection ?? "")
      .split(",")
      .map((name) => name.trim().toLowerCase())
      // Dropping these would change where the body ends.
      .filter(
        (name) => !["content-length", "transfer-encoding"].includes(name),
      ),
  ]);
  return Object.fromEntries(
    Object.entries(headers).filter(
      ([name, value]) => value !== undefined && !dropped.has(name),
    ),
  );
};

export const proxyToApi = (
  req: IncomingMessage,
  res: ServerResponse,
  apiUrl: string,
) =>
  new Promise<void>((resolve) => {
    const target = new URL(apiUrl);
    const fail = () => {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      res.writeHead(502, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ message: "The API server is unavailable" }));
    };
    res.once("close", resolve);

    try {
      const send = target.protocol === "https:" ? httpsRequest : httpRequest;
      const upstream = send(
        {
          protocol: target.protocol,
          hostname: target.hostname.replace(/^\[|\]$/g, ""),
          port: target.port,
          method: req.method,
          path: `${target.pathname.replace(/\/$/, "")}${req.url}`,
          headers: {
            ...forwardedHeaders(req.headers),
            "x-forwarded-for": req.socket.remoteAddress ?? "",
          },
        },
        (answer) => {
          const { "transfer-encoding": _encoding, ...headers } =
            forwardedHeaders(answer.headers);
          res.writeHead(answer.statusCode ?? 502, headers);
          answer.once("error", fail);
          answer.pipe(res);
        },
      );
      upstream.once("error", fail);
      res.once("close", () => upstream.destroy());
      req.pipe(upstream);
    } catch {
      fail();
    }
  });
