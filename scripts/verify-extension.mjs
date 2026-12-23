import assert from "node:assert/strict";
import { appendFile, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";

const output = "apps/extension/.output";
const unpacked = join(output, "chrome-mv3");
const manifest = JSON.parse(await readFile(join(unpacked, "manifest.json"), "utf8"));
assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.name, "ShieldCircle - Web Security Auditor");
assert.equal(manifest.version, "0.2.0");
assert.equal(manifest.content_security_policy.extension_pages, "script-src 'self'; object-src 'self'");
assert.deepEqual([...manifest.permissions].sort(), ["activeTab", "scripting", "sidePanel", "storage", "webNavigation", "webRequest"]);
assert.deepEqual(manifest.optional_host_permissions, ["http://*/*", "https://*/*"]);
assert.equal(manifest.host_permissions, undefined);
assert.equal(manifest.externally_connectable, undefined);

const names = await readdir(output);
const archives = names.filter((name) => name.endsWith(`-${manifest.version}-chrome.zip`));
assert.equal(archives.length, 1, "Expected exactly one Chrome ZIP for the manifest version.");
const [archive] = archives;
assert.match(archive, /^[a-z0-9][a-z0-9._-]*\.zip$/i);
const archivePath = `${output}/${archive}`;
const bytes = await readFile(archivePath);
const eocd = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
assert.ok(eocd >= 0, "ZIP directory was not found.");
const count = bytes.readUInt16LE(eocd + 10);
assert.ok(count > 0 && count < 1000);
let cursor = bytes.readUInt32LE(eocd + 16);
const files = new Set();
for (let index = 0; index < count; index += 1) {
  assert.equal(bytes.readUInt32LE(cursor), 0x02014b50);
  const method = bytes.readUInt16LE(cursor + 10);
  const size = bytes.readUInt32LE(cursor + 20);
  const nameSize = bytes.readUInt16LE(cursor + 28);
  const extraSize = bytes.readUInt16LE(cursor + 30);
  const commentSize = bytes.readUInt16LE(cursor + 32);
  const local = bytes.readUInt32LE(cursor + 42);
  const name = bytes.toString("utf8", cursor + 46, cursor + 46 + nameSize);
  cursor += 46 + nameSize + extraSize + commentSize;
  assert.match(name, /^(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+\.(?:js|html|json|css|png)$/i);
  assert.ok(!name.split("/").some((part) => part.startsWith(".") || part === "node_modules"));
  assert.ok(!files.has(name), `Duplicate entry: ${name}`);
  files.add(name);
  assert.equal(bytes.readUInt32LE(local), 0x04034b50);
  const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
  const packed = bytes.subarray(start, start + size);
  assert.ok(method === 0 || method === 8, "Unexpected compression method.");
  const content = method === 0 ? packed : inflateRawSync(packed, { maxOutputLength: 2 * 1024 * 1024 });
  assert.deepEqual(content, await readFile(join(unpacked, name)), `ZIP differs from built file: ${name}`);
  if (name.endsWith(".html")) assert.doesNotMatch(content.toString("utf8"), /<(?:script|link)\b[^>]*(?:src|href)=["'](?:https?:)?\/\//i);
}

for (const entry of ["manifest.json", manifest.background.service_worker, manifest.action.default_popup,
  manifest.side_panel.default_path, manifest.options_ui.page, "workspace.html", ...Object.values(manifest.icons)]) {
  assert.ok(files.has(entry), `Missing packaged entry: ${entry}`);
}
if (process.env.GITHUB_OUTPUT) {
  await appendFile(process.env.GITHUB_OUTPUT, `archive-path=${archivePath}\n`, "utf8");
}
console.log(`Verified ${archivePath}: ${files.size} files, ${bytes.length} bytes.`);
