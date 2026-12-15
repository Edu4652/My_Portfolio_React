#!/usr/bin/env node

// Runs `next start` on PORT from .env.local; Next itself ignores PORT set in .env files.

const { spawn } = require("child_process");
const path = require("path");

require("dotenv").config({ path: path.join(__dirname, "..", ".env.local") });

const port = process.env.PORT || 3000;

console.log(`🚀 Starting production server on port ${port}...`);

const child = spawn("npx", ["next", "start", "-p", port.toString()], {
  stdio: "inherit",
  shell: true,
  cwd: path.join(__dirname, ".."),
});

child.on("error", (error) => {
  console.error("❌ Error starting production server:", error);
  process.exit(1);
});

child.on("exit", (code) => {
  if (code !== 0) {
    console.error(`❌ Production server exited with code ${code}`);
    process.exit(code);
  }
});

// Forward termination signals so the Next process doesn't outlive this wrapper.
process.on("SIGINT", () => {
  console.log("\n🛑 Shutting down production server...");
  child.kill("SIGINT");
  process.exit(0);
});

process.on("SIGTERM", () => {
  console.log("\n🛑 Shutting down production server...");
  child.kill("SIGTERM");
  process.exit(0);
});
