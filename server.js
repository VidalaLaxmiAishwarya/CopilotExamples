"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { Pool } = require("pg");

if (fs.existsSync(path.join(__dirname, ".env"))) {
  process.loadEnvFile(path.join(__dirname, ".env"));
}

const pool = new Pool({ database: process.env.PGDATABASE || "water_tracker" });
pool.on("error", (error) => console.error("PostgreSQL connection error:", error.message));

const files = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/styles.css": ["styles.css", "text/css; charset=utf-8"],
  "/theme.js": ["theme.js", "text/javascript; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"]
};
const port = Number(process.env.PORT || 4173);
const MAX_OUNCES = 2147483647;

function sendJson(response, status, data) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  response.end(JSON.stringify(data));
}

function validDate(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

async function readJson(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 1024) throw new Error("Request body is too large.");
  }
  return JSON.parse(body);
}

async function handleApi(request, response, url) {
  if (request.method === "GET" && url.pathname === "/api/intake") {
    const date = url.searchParams.get("date");
    if (!validDate(date)) return sendJson(response, 400, { error: "A valid date is required." });
    const result = await pool.query("SELECT ounces FROM daily_water WHERE intake_date = $1", [date]);
    return sendJson(response, 200, { ounces: result.rowCount ? result.rows[0].ounces : 0, exists: result.rowCount > 0 });
  }

  if (request.method === "POST" && (url.pathname === "/api/intake" || url.pathname === "/api/intake/import")) {
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers["content-type"] || "")) {
      return sendJson(response, 415, { error: "Content-Type must be application/json." });
    }
    let data;
    try {
      data = await readJson(request);
    } catch (error) {
      return sendJson(response, 400, { error: "Invalid or oversized JSON body." });
    }
    if (!data || !validDate(data.date)) return sendJson(response, 400, { error: "A valid date is required." });
    if (url.pathname === "/api/intake/import") {
      if (!Number.isInteger(data.ounces) || data.ounces < 0 || data.ounces > MAX_OUNCES) {
        return sendJson(response, 400, { error: "A valid nonnegative ounce total is required." });
      }
      await pool.query("INSERT INTO daily_water (intake_date, ounces) VALUES ($1, $2) ON CONFLICT (intake_date) DO NOTHING", [data.date, data.ounces]);
      const result = await pool.query("SELECT ounces FROM daily_water WHERE intake_date = $1", [data.date]);
      return sendJson(response, 200, { ounces: result.rows[0].ounces });
    }
    if (data.change !== 8 && data.change !== -8) return sendJson(response, 400, { error: "Change must be 8 or -8 ounces." });
    const result = await pool.query(
      `INSERT INTO daily_water (intake_date, ounces) VALUES ($1, GREATEST(0, $2::integer))
       ON CONFLICT (intake_date) DO UPDATE
       SET ounces = GREATEST(0, daily_water.ounces::bigint + $2::bigint)::integer
       WHERE daily_water.ounces::bigint + $2::bigint <= $3
       RETURNING ounces`,
      [data.date, data.change, MAX_OUNCES]
    );
    if (!result.rowCount) return sendJson(response, 409, { error: "The daily total cannot be increased further." });
    return sendJson(response, 200, { ounces: result.rows[0].ounces });
  }
  return sendJson(response, 404, { error: "Not found." });
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, "http://localhost");
  if (url.pathname.startsWith("/api/")) {
    try {
      await handleApi(request, response, url);
    } catch (error) {
      console.error("Database request failed:", error.message);
      if (!response.headersSent) sendJson(response, 500, { error: "Database request failed." });
      else response.destroy();
    }
    return;
  }
  const file = files[url.pathname];
  if (!file) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }
  fs.readFile(path.join(__dirname, file[0]), (error, content) => {
    if (error) {
      console.error(`Could not read ${file[0]}:`, error.message);
      response.writeHead(500);
      response.end("Could not load file");
      return;
    }
    response.writeHead(200, { "Content-Type": file[1] });
    response.end(content);
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Daily Water is running at http://127.0.0.1:${port}`);
});
