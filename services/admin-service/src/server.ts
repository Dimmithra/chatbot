import http from "node:http";
import prisma, { checkDatabaseConnection } from "./db";
import { getAuthUser } from "./auth";
import { sendJson } from "./http";
import {
  handleCompanies,
  handleDashboard,
  handleSendReport,
  handleSettings,
} from "./routes/dashboardSettings";
import { startReportScheduler } from "./reportScheduler";
import { handleQuestions } from "./routes/questions";
import {
  handleConversations,
  handleCustomers,
  handleQaLog,
} from "./routes/analytics";

const PORT = Number(process.env.PORT || process.env.ADMIN_SERVICE_PORT || 4003);
const HOST = process.env.HOST || "0.0.0.0";

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname.replace(/\/+$/, "") || "/";
  const method = (req.method || "GET").toUpperCase();

  try {
    if (
      method === "GET" &&
      (pathname === "/api/admin/health" || pathname === "/health")
    ) {
      const db = await checkDatabaseConnection();
      return sendJson(res, db.ok ? 200 : 503, {
        status: db.ok ? "ok" : "degraded",
        service: "admin-service",
        database: db.ok ? "connected" : "error",
        ...(db.error ? { error: db.error } : {}),
      });
    }

    const user = await getAuthUser(req);
    if (!user) {
      return sendJson(res, 401, { error: "Unauthorized" });
    }

    if (method === "GET" && pathname === "/api/admin/dashboard") {
      return await handleDashboard(user, url, res);
    }

    if (method === "POST" && pathname === "/api/admin/settings/send-report") {
      return await handleSendReport(user, url, req, res);
    }

    if (pathname === "/api/admin/settings") {
      return await handleSettings(method, user, url, req, res);
    }

    if (pathname === "/api/admin/companies") {
      return await handleCompanies(method, user, null, req, res);
    }
    if (pathname.startsWith("/api/admin/companies/")) {
      const id = pathname.slice("/api/admin/companies/".length);
      return await handleCompanies(method, user, id, req, res);
    }

    if (pathname === "/api/admin/questions/bulk") {
      return await handleQuestions(method, user, url, null, "bulk", req, res);
    }
    if (pathname === "/api/admin/questions/reorder") {
      return await handleQuestions(method, user, url, null, "reorder", req, res);
    }
    if (pathname === "/api/admin/questions") {
      return await handleQuestions(method, user, url, null, "list", req, res);
    }
    if (pathname.startsWith("/api/admin/questions/")) {
      const id = pathname.slice("/api/admin/questions/".length);
      return await handleQuestions(method, user, url, id, "list", req, res);
    }

    if (method === "GET" && pathname === "/api/admin/customers/export") {
      return await handleCustomers(user, url, null, true, res);
    }
    if (method === "GET" && pathname === "/api/admin/customers") {
      return await handleCustomers(user, url, null, false, res);
    }
    if (method === "GET" && pathname.startsWith("/api/admin/customers/")) {
      const id = pathname.slice("/api/admin/customers/".length);
      return await handleCustomers(user, url, id, false, res);
    }

    if (method === "GET" && pathname === "/api/admin/conversations") {
      return await handleConversations(user, url, null, res);
    }
    if (method === "GET" && pathname.startsWith("/api/admin/conversations/")) {
      const id = pathname.slice("/api/admin/conversations/".length);
      return await handleConversations(user, url, id, res);
    }

    if (method === "GET" && pathname === "/api/admin/qa-log/export") {
      return await handleQaLog(user, url, true, res);
    }
    if (method === "GET" && pathname === "/api/admin/qa-log") {
      return await handleQaLog(user, url, false, res);
    }

    return sendJson(res, 404, {
      error: "Not Found",
      service: "admin-service",
      path: pathname,
    });
  } catch (err) {
    console.error("[admin-service] Error:", err);
    return sendJson(res, 500, {
      error: "Internal server error",
      service: "admin-service",
    });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[admin-service] listening on http://${HOST}:${PORT}`);
  prisma.$connect().catch((err) => {
    console.error("[admin-service] Initial DB connect failed:", err);
  });
  startReportScheduler();
});

