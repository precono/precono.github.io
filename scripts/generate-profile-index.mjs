#!/usr/bin/env node
// Generate the hosted profile index (profile -> profile_digest) at
// public/schema/<version>/profiles/index.json from the published profile
// fragments. Deterministic: rerunning produces the same bytes.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildProfileIndex } from "./profile-index.mjs";

const SCHEMA_VERSION = "0.3";
const schemaDir = join(process.cwd(), "public", "schema", SCHEMA_VERSION);
const enums = JSON.parse(readFileSync(join(schemaDir, "enums.json"), "utf8"));
const index = buildProfileIndex(
  join(schemaDir, "profiles"),
  enums.schema_version,
);
const target = join(schemaDir, "profiles", "index.json");
writeFileSync(target, `${JSON.stringify(index, null, 2)}\n`);
console.log(
  `wrote ${target} (${Object.keys(index.profiles).length} profiles)`,
);
