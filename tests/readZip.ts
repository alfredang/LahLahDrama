// Reads a ZIP without the unzip program, which Windows does not have. Checks every file's CRC.
// Where unzip exists, it gets a say too: it is not our own code.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import zlib from "node:zlib";

export function readZip(file: string): Map<string, Buffer> {
  const b = fs.readFileSync(file);
  const end = b.lastIndexOf(Buffer.from("PK\x05\x06", "latin1"));
  if (end < 0) throw new Error("Not a ZIP file.");
  const out = new Map<string, Buffer>();
  let at = b.readUInt32LE(end + 16);
  for (let i = b.readUInt16LE(end + 10); i > 0; i--) {
    if (b.readUInt32LE(at) !== 0x02014b50) throw new Error("Damaged list of files.");
    const [method, crc, packed, nameLen, extra, comment, local] = [b.readUInt16LE(at + 10), b.readUInt32LE(at + 16), b.readUInt32LE(at + 20), b.readUInt16LE(at + 28), b.readUInt16LE(at + 30), b.readUInt16LE(at + 32), b.readUInt32LE(at + 42)];
    const name = b.toString("utf8", at + 46, at + 46 + nameLen);
    const from = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
    const raw = b.subarray(from, from + packed);
    const data = method === 8 ? zlib.inflateRawSync(raw) : raw;
    if (zlib.crc32(data) !== crc) throw new Error(`Damaged file: ${name}`);
    out.set(name, data);
    at += 46 + nameLen + extra + comment;
  }
  const other = spawnSync("unzip", ["-tq", file]);
  if (!other.error && other.status !== 0) throw new Error(`unzip says: ${other.stdout}${other.stderr}`);
  return out;
}
