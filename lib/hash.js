/** 文件 SHA-256：流式读取，大文件也不会撑爆内存。 */

const crypto = require("crypto");
const fs = require("fs");
const fsp = require("fs/promises");

const CHUNK = 1024 * 1024; // 1MB
const PREFIX_BYTES = 4096; // 4KB

/**
 * @param {string} filePath
 * @returns {Promise<string>} 十六进制摘要
 */
function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath, { highWaterMark: CHUNK });
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

/**
 * 读取文件前 maxBytes 字节并计算 SHA-256，用于大文件全量哈希前的快速预筛。
 * @param {string} filePath
 * @param {number} [maxBytes=4096]
 * @returns {Promise<string>}
 */
async function sha256Prefix(filePath, maxBytes = PREFIX_BYTES) {
  const fh = await fsp.open(filePath, "r");
  try {
    const buf = Buffer.allocUnsafe(maxBytes);
    let offset = 0;
    while (offset < maxBytes) {
      const { bytesRead } = await fh.read(buf, offset, maxBytes - offset, offset);
      if (bytesRead === 0) break;
      offset += bytesRead;
    }
    return crypto.createHash("sha256").update(buf.subarray(0, offset)).digest("hex");
  } finally {
    await fh.close();
  }
}

/** 字符串 SHA-256（测试与工具用途）。 */
function sha256String(text) {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

module.exports = { sha256File, sha256Prefix, sha256String, PREFIX_BYTES };
