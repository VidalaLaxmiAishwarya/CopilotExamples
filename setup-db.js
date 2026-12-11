"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { Client } = require("pg");

if (fs.existsSync(path.join(__dirname, ".env"))) {
  process.loadEnvFile(path.join(__dirname, ".env"));
}

async function setup() {
  const database = process.env.PGDATABASE || "water_tracker";
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(database)) {
    throw new Error("PGDATABASE must be a lowercase PostgreSQL identifier (letters, digits, and underscores).");
  }

  const admin = new Client({ database: "postgres" });
  await admin.connect();
  try {
    const existing = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [database]);
    if (existing.rowCount === 0) {
      await admin.query(`CREATE DATABASE "${database}"`);
      console.log(`Created database ${database}.`);
    } else {
      console.log(`Database ${database} already exists; keeping existing data.`);
    }
  } finally {
    await admin.end();
  }

  const client = new Client({ database });
  await client.connect();
  try {
    await client.query(fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8"));
    console.log("Daily water table is ready.");
  } finally {
    await client.end();
  }
}

setup().catch((error) => {
  console.error("Database setup failed:", error.message);
  process.exitCode = 1;
});
