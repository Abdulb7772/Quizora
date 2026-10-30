import "server-only";

import { MongoClient, type Db } from "mongodb";

import { getEnv } from "@/lib/env";

declare global {
  var mongodbClientPromise: Promise<MongoClient> | undefined;
}

let clientPromise: Promise<MongoClient> | undefined;

export async function getDatabase(): Promise<Db> {
  const env = getEnv();
  clientPromise ??=
    global.mongodbClientPromise ?? new MongoClient(env.MONGODB_URI).connect();

  if (process.env.NODE_ENV !== "production") {
    global.mongodbClientPromise ??= clientPromise;
  }

  const connectedClient = await clientPromise;
  return connectedClient.db(env.MONGODB_DB_NAME);
}
