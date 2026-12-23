// Funciona igual em Windows, macOS e Linux.
Object.assign(process.env, { SKY_MODE: "demo", SKY_DB_PATH: ".data/demo.db", HOST: "127.0.0.1", PORT: "4330", ...process.env });
await import("../dist/server/entry.mjs");
