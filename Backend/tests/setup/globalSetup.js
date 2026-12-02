import { MongoMemoryServer } from "mongodb-memory-server";

let mongod;

// Starts one disposable mongod for the whole run. Tests never touch a
// real database: the URI is handed to workers through vitest's provide().
export async function setup({ provide }) {
  mongod = await MongoMemoryServer.create();
  provide("mongoUri", mongod.getUri());
}

export async function teardown() {
  await mongod?.stop();
}
