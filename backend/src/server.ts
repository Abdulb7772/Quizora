import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { MongoClient, type Db } from "mongodb";

import { env } from "./config/env.js";

let database: Db | null = null;
let mongoClient: MongoClient | null = null;

async function getDatabase(): Promise<Db | null> {
  if (!env.MONGODB_URI) {
    return null;
  }

  mongoClient ??= new MongoClient(env.MONGODB_URI);
  await mongoClient.connect();
  database ??= mongoClient.db(env.MONGODB_DB_NAME);
  return database;
}

function sendJson(
  response: ServerResponse,
  status: number,
  payload: Record<string, unknown>,
) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": env.FRONTEND_URL,
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  });
  response.end(JSON.stringify(payload));
}

async function handleRequest(
  request: IncomingMessage,
  response: ServerResponse,
) {
  if (request.method === "OPTIONS") {
    sendJson(response, 204, {});
    return;
  }

  if (request.method === "GET" && request.url === "/health") {
    const connectedDatabase = await getDatabase();
    if (connectedDatabase) {
      await connectedDatabase.command({ ping: 1 });
    }

    sendJson(response, 200, {
      status: "ok",
      service: "quizora-backend",
      database: connectedDatabase ? "connected" : "not_configured",
    });
    return;
  }

  if (request.method === "GET" && request.url === "/api/v1") {
    sendJson(response, 200, {
      service: "quizora-backend",
      version: "v1",
      modules: ["auth", "school-admin", "teacher", "student"],
    });
    return;
  }

  sendJson(response, 404, { error: "Route not found" });
}

const server = createServer((request, response) => {
  handleRequest(request, response).catch((error: unknown) => {
    console.error("Backend request failed", error);
    sendJson(response, 500, { error: "Internal server error" });
  });
});

server.listen(env.PORT, () => {
  console.log(`Quizora backend listening on http://localhost:${env.PORT}`);
});

async function shutdown(signal: string) {
  console.log(`Received ${signal}; shutting down.`);
  server.close();
  await mongoClient?.close();
  process.exit(0);
}

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));
