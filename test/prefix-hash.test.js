const test = require("node:test");
const assert = require("node:assert");
const fsp = require("fs/promises");
const path = require("path");
const os = require("os");

const { sha256Prefix, sha256String, PREFIX_BYTES } = require("../lib/hash");
const { findDuplicates } = require("../lib/scan");

test("sha256Prefix 仅对前 maxBytes 字节计算哈希", async () => {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), "dupscan-prefix-"));
  try {
    const file = path.join(root, "sample.bin");
    const head = "A".repeat(PREFIX_BYTES);
    const tail = "B".repeat(2048);
    await fsp.writeFile(file, head + tail);
    const digest = await sha256Prefix(file, PREFIX_BYTES);
    assert.strictEqual(digest, sha256String(head));
  } finally {
    await fsp.rm(root, { recursive: true, force: true });
  }
});

test("findDuplicates 对同大小但前缀不同的大文件跳过全量哈希", async () => {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), "dupscan-prefix-skip-"));
  try {
    const size = PREFIX_BYTES + 2048;
    await fsp.writeFile(path.join(root, "a.bin"), "A".repeat(size));
    await fsp.writeFile(path.join(root, "b.bin"), "B".repeat(size));
    const result = await findDuplicates(root);
    assert.strictEqual(result.groups.length, 0);
    assert.strictEqual(result.hashed, 0);
  } finally {
    await fsp.rm(root, { recursive: true, force: true });
  }
});

test("findDuplicates 对前缀相同的大文件仍能区分后缀差异并识别真正重复", async () => {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), "dupscan-prefix-match-"));
  try {
    const sharedPrefix = "P".repeat(PREFIX_BYTES);
    await fsp.writeFile(path.join(root, "dup1.bin"), sharedPrefix + "X".repeat(1024));
    await fsp.writeFile(path.join(root, "dup2.bin"), sharedPrefix + "X".repeat(1024));
    await fsp.writeFile(path.join(root, "diff.bin"), sharedPrefix + "Y".repeat(1024));
    const result = await findDuplicates(root);
    assert.strictEqual(result.groups.length, 1);
    assert.strictEqual(result.groups[0].files.length, 2);
    assert.strictEqual(result.hashed, 3);
  } finally {
    await fsp.rm(root, { recursive: true, force: true });
  }
});
