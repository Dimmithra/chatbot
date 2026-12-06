import http, { type IncomingMessage, type ServerResponse } from "node:http";
import https from "node:https";
import net from "node:net";
import type { Duplex } from "node:stream";
import { getClientIp, hasSessionCookie, logGatewayRequest } from "./middleware";

const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 64 });
const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 64 });

export function proxyHttpRequest(
  req: IncomingMessage,
  res: ServerResponse,
  targetBaseUrl: string,
  serviceName: string,
  requestId: string,
  timeoutMs: number
): void {
  const startTime = Date.now();
  const target = new URL(targetBaseUrl);
  const isHttps = target.protocol === "https:";
  const client = isHttps ? https : http;

  const clientIp = getClientIp(req);
  const existingForwardedFor = req.headers["x-forwarded-for"];
  const forwardedFor =
    typeof existingForwardedFor === "string" && existingForwardedFor.length > 0
      ? `${existingForwardedFor}, ${clientIp}`
      : clientIp;

  const upstreamHeaders: http.OutgoingHttpHeaders = {
    ...req.headers,
    host: target.host,
    "x-forwarded-for": forwardedFor,
    "x-forwarded-host": req.headers.host || "",
    "x-forwarded-proto":
      (req.headers["x-forwarded-proto"] as string) || "http",
    "x-request-id": requestId,
    "x-gateway-service": serviceName,
    "x-gateway-forwarded": "true",
    "x-gateway-session-present": hasSessionCookie(req) ? "true" : "false",
  };

  const options: http.RequestOptions = {
    protocol: target.protocol,
    hostname: target.hostname,
    port: target.port || (isHttps ? 443 : 80),
    method: req.method,
    path: req.url || "/",
    headers: upstreamHeaders,
    agent: isHttps ? httpsAgent : httpAgent,
    timeout: timeoutMs,
  };

  const proxyReq = client.request(options, (proxyRes) => {
    const responseHeaders: http.OutgoingHttpHeaders = {
      ...proxyRes.headers,
      "x-request-id": requestId,
      "x-gateway-service": serviceName,
    };

    const statusCode = proxyRes.statusCode || 502;
    res.writeHead(statusCode, responseHeaders);
    proxyRes.pipe(res);

    proxyRes.on("end", () => {
      logGatewayRequest(
        requestId,
        req.method || "GET",
        req.url || "/",
        serviceName,
        statusCode,
        Date.now() - startTime
      );
    });
  });

  proxyReq.on("timeout", () => {
    proxyReq.destroy(new Error("Upstream request timed out"));
  });

  proxyReq.on("error", (err) => {
    const isTimeout = err.message.includes("timed out");
    const statusCode = isTimeout ? 504 : 502;

    logGatewayRequest(
      requestId,
      req.method || "GET",
      req.url || "/",
      serviceName,
      statusCode,
      Date.now() - startTime
    );

    if (res.headersSent) {
      res.end();
      return;
    }

    const isApi = (req.url || "").startsWith("/api/");
    if (isApi) {
      res.writeHead(statusCode, {
        "Content-Type": "application/json",
        "x-request-id": requestId,
        "x-gateway-service": serviceName,
      });
      res.end(
        JSON.stringify({
          error: isTimeout ? "Gateway Timeout" : "Bad Gateway",
          service: serviceName,
          message: err.message,
          requestId,
        })
      );
    } else {
      res.writeHead(statusCode, {
        "Content-Type": "text/plain",
        "x-request-id": requestId,
        "x-gateway-service": serviceName,
      });
      res.end(
        `${isTimeout ? "504 Gateway Timeout" : "502 Bad Gateway"} (${serviceName}): ${err.message}`
      );
    }
  });

  req.pipe(proxyReq);
}

export function proxyWebSocketUpgrade(
  req: IncomingMessage,
  clientSocket: Duplex,
  head: Buffer,
  targetBaseUrl: string
): void {
  const target = new URL(targetBaseUrl);
  const port = Number(target.port || (target.protocol === "https:" ? 443 : 80));

  const upstreamSocket = net.connect(port, target.hostname, () => {
    const headers = Object.entries(req.headers)
      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : v}`)
      .join("\r\n");

    upstreamSocket.write(
      `${req.method} ${req.url} HTTP/${req.httpVersion}\r\n${headers}\r\n\r\n`
    );
    if (head.length > 0) {
      upstreamSocket.write(head);
    }

    upstreamSocket.pipe(clientSocket);
    clientSocket.pipe(upstreamSocket);
  });

  upstreamSocket.on("error", () => {
    clientSocket.destroy();
  });

  clientSocket.on("error", () => {
    upstreamSocket.destroy();
  });
}

