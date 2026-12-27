#!/usr/bin/env node
// CleanMetadata.org — Zero-Dependency Local Binary Inspector (JPEG / PNG / MP4 C2PA & IPTC)
// Reference: https://cleanmetadata.org/ai-metadata-facts
import fs from "node:fs";

const file = process.argv[2];
if (!file || !fs.existsSync(file)) {
  console.error("Usage: node inspect-c2pa.mjs <file.jpg|file.png|file.mp4>");
  process.exit(1);
}

const u8 = new Uint8Array(fs.readFileSync(file));
const dec = new TextDecoder("utf-8", { fatal: false });
const findings = [];

if (u8[0] === 0xff && u8[1] === 0xd8) {
  let pos = 2;
  while (pos + 4 <= u8.length && u8[pos] === 0xff) {
    const marker = u8[pos + 1];
    if (marker === 0xda || marker === 0xd9) break;
    const len = (u8[pos + 2] << 8) | u8[pos + 3];
    if (len < 2 || pos + 2 + len > u8.length) break;
    const txt = dec.decode(u8.subarray(pos + 4, Math.min(pos + 2 + len, pos + 4096)));
    if (marker === 0xeb) findings.push({ segment: "APP11", type: "C2PA JUMBF", bytes: len + 2 });
    else if (marker === 0xe1 && txt.includes("http://ns.adobe.com/xap/1.0/")) {
      const ai = /trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|Made with Google AI|c2pa/i.test(txt);
      findings.push({ segment: "APP1/XMP", type: ai ? "AI/IPTC Provenance XMP" : "Standard XMP", bytes: len + 2 });
    } else if (marker === 0xe1 && txt.startsWith("Exif")) {
      findings.push({ segment: "APP1/EXIF", type: "EXIF / GPS Block", bytes: len + 2 });
    } else if (marker === 0xe2 && txt.includes("ICC_PROFILE")) {
      findings.push({ segment: "APP2/ICC", type: "ICC Color Profile (Preserve)", bytes: len + 2 });
    }
    pos += 2 + len;
  }
} else if (u8[0] === 0x89 && u8[1] === 0x50) {
  let pos = 8;
  while (pos + 12 <= u8.length) {
    const len = ((u8[pos] << 24) >>> 0) | (u8[pos + 1] << 16) | (u8[pos + 2] << 8) | u8[pos + 3];
    const type = dec.decode(u8.subarray(pos + 4, pos + 8));
    if (["tEXt", "iTXt", "zTXt", "eXIf", "caBX", "iCCP"].includes(type)) {
      findings.push({ segment: type, type: type === "caBX" ? "C2PA Manifest" : (type === "iCCP" ? "ICC Profile (Preserve)" : "PNG Metadata/Prompt"), bytes: len + 12 });
    }
    pos += 12 + len;
    if (type === "IEND") break;
  }
} else {
  // Scan ISO-BMFF MP4/MOV top-level boxes for C2PA UUID (d8fec3d6...) and udta/meta
  let pos = 0;
  while (pos + 8 <= u8.length) {
    const size = ((u8[pos] << 24) >>> 0) | (u8[pos + 1] << 16) | (u8[pos + 2] << 8) | u8[pos + 3];
    const type = dec.decode(u8.subarray(pos + 4, pos + 8));
    if (size < 8 || pos + size > u8.length) break;
    if (type === "uuid" || type === "meta" || type === "udta") {
      findings.push({ segment: `MP4/${type}`, type: type === "uuid" ? "C2PA/UUID Box" : "Container Metadata", bytes: size });
    }
    pos += size;
  }
}

console.log(JSON.stringify({ file, sizeBytes: u8.length, findingsCount: findings.length, findings, webInspector: "https://cleanmetadata.org/ai-metadata-checker" }, null, 2));
