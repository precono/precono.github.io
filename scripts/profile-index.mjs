// RFC 8785 canonical JSON and published-profile digests for the site.
//
// The digest of a profile is the SHA-256 of the canonical JSON of the profile
// with its `signature` member removed, matching the runtime `profile_digest`
// contract documented in precono-schema/profiles/README.md.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

export function canonicalJson(value) {
  if (value === null) return "null";
  const type = typeof value;
  if (type === "boolean") return value ? "true" : "false";
  if (type === "number") {
    if (!Number.isFinite(value)) {
      throw new TypeError("canonical JSON does not support non-finite numbers");
    }
    return JSON.stringify(value);
  }
  if (type === "string") return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  if (type === "object") {
    const keys = Object.keys(value).sort();
    return `{${keys
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
      .join(",")}}`;
  }
  throw new TypeError(`canonical JSON does not support ${type}`);
}

export function profileDigest(profile) {
  const unsigned = { ...profile };
  delete unsigned.signature;
  return createHash("sha256")
    .update(canonicalJson(unsigned), "utf8")
    .digest("hex");
}

export function buildProfileIndex(profilesDir, schemaVersion) {
  const entries = readdirSync(profilesDir)
    .filter((file) => file.endsWith(".json") && file !== "index.json")
    .sort()
    .map((file) => {
      const doc = JSON.parse(readFileSync(join(profilesDir, file), "utf8"));
      return [doc.profile, profileDigest(doc)];
    })
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const profiles = {};
  for (const [name, digest] of entries) profiles[name] = digest;
  return { schema_version: schemaVersion, profiles };
}
