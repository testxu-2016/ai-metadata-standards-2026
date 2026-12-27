#!/usr/bin/env node
// CleanMetadata.org — 100% Local Zero-Upload MCP Server (Model Context Protocol, stdio JSON-RPC 2.0)
// Works with Claude Desktop, Cursor, VS Code, and Claude Code — zero external dependencies, Node 18+.
// Docs & Web Workstation (11 formats): https://cleanmetadata.org/

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

const dec = new TextDecoder("utf-8", { fatal: false });
const enc = new TextEncoder();

export function detectFormat(u8, filePath = "") {
  if (u8.length >= 2 && u8[0] === 0xff && u8[1] === 0xd8) return "jpeg";
  if (u8.length >= 8 && u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4e && u8[3] === 0x47) return "png";
  if (u8.length >= 12 && dec.decode(u8.subarray(4, 8)) === "ftyp") return "mp4";
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "jpeg";
  if (ext === ".png") return "png";
  if (ext === ".mp4" || ext === ".mov") return "mp4";
  return "unknown";
}

export function inspectBuffer(u8, filePath = "") {
  const format = detectFormat(u8, filePath);
  const findings = [];

  if (format === "jpeg") {
    let pos = 2;
    while (pos + 4 <= u8.length && u8[pos] === 0xff) {
      const marker = u8[pos + 1];
      if (marker === 0xda || marker === 0xd9) break;
      const len = (u8[pos + 2] << 8) | u8[pos + 3];
      if (len < 2 || pos + 2 + len > u8.length) break;
      const txt = dec.decode(u8.subarray(pos + 4, Math.min(pos + 2 + len, pos + 8192)));
      if (marker === 0xeb) {
        findings.push({ segment: "APP11", type: "C2PA Content Credentials (JUMBF)", isAi: true, bytes: len + 2 });
      } else if (marker === 0xe1 && txt.includes("http://ns.adobe.com/xap/1.0/")) {
        const isAi = /trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|Made with Google AI|c2pa|DigitalSourceType|Firefly|Midjourney|DALL-E|ChatGPT|OpenAI/i.test(txt);
        findings.push({ segment: "APP1/XMP", type: isAi ? "AI / IPTC DigitalSourceType XMP" : "Adobe / Standard XMP", isAi, bytes: len + 2 });
      } else if (marker === 0xe1 && txt.startsWith("Exif")) {
        const hasGps = /GPS/.test(txt);
        const isAi = /Midjourney|Stable Diffusion|ComfyUI|DALL-E|Made with Google AI|ChatGPT/i.test(txt);
        findings.push({ segment: "APP1/EXIF", type: isAi ? "EXIF with AI Software Tag" : (hasGps ? "EXIF + GPS Coordinates" : "Camera EXIF Block"), isAi, bytes: len + 2 });
      } else if (marker === 0xe2 && txt.includes("ICC_PROFILE")) {
        findings.push({ segment: "APP2/ICC", type: "ICC Color Profile (Preserved on Strip)", isAi: false, preserve: true, bytes: len + 2 });
      } else if (marker === 0xfe) {
        const isAi = /Midjourney|Stable Diffusion|ComfyUI|prompt|C2PA|AI/i.test(txt);
        findings.push({ segment: "COM", type: isAi ? "JPEG Comment (AI Prompt/Tag)" : "JPEG Comment", isAi, bytes: len + 2 });
      }
      pos += 2 + len;
    }
  } else if (format === "png") {
    let pos = 8;
    while (pos + 12 <= u8.length) {
      const len = ((u8[pos] << 24) >>> 0) | (u8[pos + 1] << 16) | (u8[pos + 2] << 8) | u8[pos + 3];
      const type = dec.decode(u8.subarray(pos + 4, pos + 8));
      if (pos + 12 + len > u8.length) break;
      if (["tEXt", "iTXt", "zTXt", "eXIf", "caBX", "iCCP"].includes(type)) {
        const txt = dec.decode(u8.subarray(pos + 8, Math.min(pos + 8 + len, pos + 4096)));
        const isAi = type === "caBX" || /trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|parameters|prompt|workflow|Midjourney|ComfyUI|Stable Diffusion|c2pa|Made with Google AI/i.test(txt);
        findings.push({
          segment: `PNG/${type}`,
          type: type === "caBX" ? "C2PA Manifest Chunk" : (type === "iCCP" ? "ICC Color Profile (Preserved)" : (isAi ? "AI Prompt / Provenance Chunk" : "PNG Metadata Chunk")),
          isAi,
          preserve: type === "iCCP",
          bytes: len + 12,
        });
      }
      pos += 12 + len;
      if (type === "IEND") break;
    }
  } else if (format === "mp4") {
    let pos = 0;
    while (pos + 8 <= u8.length) {
      const size = ((u8[pos] << 24) >>> 0) | (u8[pos + 1] << 16) | (u8[pos + 2] << 8) | u8[pos + 3];
      const type = dec.decode(u8.subarray(pos + 4, pos + 8));
      if (size < 8 || pos + size > u8.length) break;
      if (type === "uuid" || type === "meta" || type === "udta") {
        const sample = dec.decode(u8.subarray(pos + 8, Math.min(pos + size, pos + 4096)));
        const isC2paUuid = type === "uuid" && u8[pos + 8] === 0xd8 && u8[pos + 9] === 0xfe && u8[pos + 10] === 0xc3 && u8[pos + 11] === 0xd6;
        const isAi = isC2paUuid || /c2pa|jumb|trainedAlgorithmicMedia|OpenAI|Sora|Runway|Google AI/i.test(sample);
        findings.push({
          segment: `MP4/${type}`,
          type: isC2paUuid ? "C2PA JUMBF UUID Box" : (isAi ? "AI Provenance Container Box" : "MP4 Container Metadata"),
          isAi,
          bytes: size,
        });
      }
      pos += size;
    }
  }

  const aiTriggers = findings.filter((f) => f.isAi);
  const nonPreserve = findings.filter((f) => !f.preserve);
  return {
    format,
    sizeBytes: u8.length,
    findingsCount: nonPreserve.length,
    aiTriggersCount: aiTriggers.length,
    instagramAiLabelRisk: aiTriggers.length > 0 ? "HIGH" : (nonPreserve.length > 0 ? "LOW" : "NONE"),
    findings,
  };
}

export function stripBufferLossless(u8, filePath = "") {
  const format = detectFormat(u8, filePath);
  if (format === "jpeg") {
    const out = [u8.subarray(0, 2)];
    let pos = 2;
    while (pos + 4 <= u8.length && u8[pos] === 0xff) {
      const marker = u8[pos + 1];
      if (marker === 0xda || marker === 0xd9) {
        out.push(u8.subarray(pos));
        break;
      }
      const len = (u8[pos + 2] << 8) | u8[pos + 3];
      if (len < 2 || pos + 2 + len > u8.length) {
        out.push(u8.subarray(pos));
        break;
      }
      const segEnd = pos + 2 + len;
      // Drop APP1 (EXIF/XMP), APP11 (C2PA JUMBF), APP13 (IPTC/Photoshop), COM (0xFE)
      // Preserve APP0 (JFIF), APP2 (ICC Profile), DQT, DHT, SOF, SOS untouched!
      const drop = marker === 0xe1 || marker === 0xeb || marker === 0xed || marker === 0xfe;
      if (!drop) out.push(u8.subarray(pos, segEnd));
      pos = segEnd;
    }
    return Buffer.concat(out);
  }

  if (format === "png") {
    const out = [u8.subarray(0, 8)];
    let pos = 8;
    const dropTypes = new Set(["tEXt", "iTXt", "zTXt", "eXIf", "caBX"]);
    while (pos + 12 <= u8.length) {
      const len = ((u8[pos] << 24) >>> 0) | (u8[pos + 1] << 16) | (u8[pos + 2] << 8) | u8[pos + 3];
      const type = dec.decode(u8.subarray(pos + 4, pos + 8));
      const chunkEnd = pos + 12 + len;
      if (chunkEnd > u8.length) break;
      if (!dropTypes.has(type)) out.push(u8.subarray(pos, chunkEnd));
      pos = chunkEnd;
      if (type === "IEND") break;
    }
    return Buffer.concat(out);
  }

  if (format === "mp4") {
    // Neutralize top-level C2PA uuid / meta / udta boxes in-place into 'free' boxes (zero re-encode, preserves moov stco/co64 offsets!)
    const copy = Buffer.from(u8);
    let pos = 0;
    while (pos + 8 <= copy.length) {
      const size = copy.readUInt32BE(pos);
      const type = copy.subarray(pos + 4, pos + 8).toString("ascii");
      if (size < 8 || pos + size > copy.length) break;
      if (type === "uuid" || type === "meta" || type === "udta") {
        copy.write("free", pos + 4, 4, "ascii");
        copy.fill(0, pos + 8, pos + size);
      }
      pos += size;
    }
    return copy;
  }

  throw new Error(`Unsupported format "${format}". Supported local MCP formats: JPEG, PNG, MP4, MOV. For HEIC/AVIF/PDF/DOCX/XLSX/PPTX use https://cleanmetadata.org/`);
}

const TOOLS = [
  {
    name: "inspect_ai_metadata",
    description: "Inspect a local JPEG, PNG, MP4, or MOV file for hidden C2PA Content Credentials, IPTC DigitalSourceType (Instagram/TikTok AI Info triggers), EXIF/GPS, and AI generator prompts. 100% local, zero bytes uploaded.",
    inputSchema: {
      type: "object",
      properties: {
        file_path: { type: "string", description: "Absolute or relative path to the local image or video file." },
      },
      required: ["file_path"],
    },
  },
  {
    name: "strip_ai_metadata_lossless",
    description: "Losslessly strip C2PA, IPTC AI labels, XMP, EXIF, GPS, and AI prompt chunks from a local JPEG, PNG, MP4, or MOV file (0% re-encoding, preserves ICC color profiles). Saves a clean copy next to the original and automatically re-scans the output to verify 0 AI triggers remain.",
    inputSchema: {
      type: "object",
      properties: {
        file_path: { type: "string", description: "Path to the source file on disk (original is never overwritten)." },
        output_path: { type: "string", description: "Optional destination path. Defaults to <name>-clean.<ext> next to the original." },
      },
      required: ["file_path"],
    },
  },
  {
    name: "scan_directory_ai_labels",
    description: "Scan a local folder of JPEG, PNG, MP4, and MOV files (up to 100 files) and report which files carry C2PA or IPTC DigitalSourceType triggers likely to receive Instagram/TikTok 'AI Info' badges. 100% local.",
    inputSchema: {
      type: "object",
      properties: {
        dir_path: { type: "string", description: "Path to the local folder to scan." },
        max_files: { type: "number", description: "Maximum number of files to inspect (default 50, max 100)." },
      },
      required: ["dir_path"],
    },
  },
];

function handleToolCall(name, args = {}) {
  if (name === "inspect_ai_metadata") {
    const filePath = path.resolve(String(args.file_path || ""));
    if (!fs.existsSync(filePath)) throw new Error(`File not found: ${filePath}`);
    const u8 = new Uint8Array(fs.readFileSync(filePath));
    const report = inspectBuffer(u8, filePath);
    return { file: filePath, zeroUpload: true, ...report, webWorkstation: "https://cleanmetadata.org/" };
  }

  if (name === "strip_ai_metadata_lossless") {
    const filePath = path.resolve(String(args.file_path || ""));
    if (!fs.existsSync(filePath)) throw new Error(`File not found: ${filePath}`);
    const parsed = path.parse(filePath);
    const outPath = args.output_path
      ? path.resolve(String(args.output_path))
      : path.join(parsed.dir, `${parsed.name}-clean${parsed.ext}`);
    const orig = new Uint8Array(fs.readFileSync(filePath));
    const before = inspectBuffer(orig, filePath);
    const cleaned = stripBufferLossless(orig, filePath);
    fs.writeFileSync(outPath, cleaned);
    // 100% automatic post-clean re-scan verification
    const after = inspectBuffer(new Uint8Array(cleaned), outPath);
    return {
      sourceFile: filePath,
      outputFile: outPath,
      zeroUpload: true,
      losslessPixelReencode: false,
      bytesBefore: orig.length,
      bytesAfter: cleaned.length,
      bytesRemoved: orig.length - cleaned.length,
      aiTriggersBefore: before.aiTriggersCount,
      aiTriggersAfter: after.aiTriggersCount,
      reScanVerified: after.aiTriggersCount === 0,
      remainingFindings: after.findings,
      webWorkstation: "https://cleanmetadata.org/",
    };
  }

  if (name === "scan_directory_ai_labels") {
    const dirPath = path.resolve(String(args.dir_path || ""));
    if (!fs.existsSync(dirPath) || !fs.statSync(dirPath).isDirectory()) {
      throw new Error(`Directory not found: ${dirPath}`);
    }
    const maxFiles = Math.min(Math.max(Number(args.max_files) || 50, 1), 100);
    const exts = new Set([".jpg", ".jpeg", ".png", ".mp4", ".mov"]);
    const entries = fs.readdirSync(dirPath).filter((f) => exts.has(path.extname(f).toLowerCase())).slice(0, maxFiles);
    const results = entries.map((fname) => {
      const full = path.join(dirPath, fname);
      const u8 = new Uint8Array(fs.readFileSync(full));
      const rep = inspectBuffer(u8, full);
      return {
        file: fname,
        format: rep.format,
        sizeBytes: rep.sizeBytes,
        aiTriggersCount: rep.aiTriggersCount,
        findingsCount: rep.findingsCount,
        instagramAiLabelRisk: rep.instagramAiLabelRisk,
      };
    });
    const flagged = results.filter((r) => r.aiTriggersCount > 0);
    return {
      directory: dirPath,
      zeroUpload: true,
      scannedCount: results.length,
      flaggedAiRiskCount: flagged.length,
      files: results,
      webWorkstation: "https://cleanmetadata.org/",
    };
  }

  throw new Error(`Unknown tool: ${name}`);
}

function sendJson(obj) {
  process.stdout.write(JSON.stringify(obj) + "\n");
}

function startServer() {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let req;
    try {
      req = JSON.parse(trimmed);
    } catch {
      sendJson({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
      return;
    }
    const id = req.id ?? null;
    if (req.method === "notifications/initialized" || req.method === "initialized") return;

    if (req.method === "initialize") {
      sendJson({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "cleanmetadata-mcp", version: "1.0.0" },
        },
      });
      return;
    }

    if (req.method === "tools/list") {
      sendJson({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
      return;
    }

    if (req.method === "tools/call") {
      try {
        const result = handleToolCall(req.params?.name, req.params?.arguments || {});
        sendJson({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          },
        });
      } catch (err) {
        sendJson({
          jsonrpc: "2.0",
          id,
          result: {
            isError: true,
            content: [{ type: "text", text: String(err?.message || err) }],
          },
        });
      }
      return;
    }

    if (id !== null) {
      sendJson({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${req.method}` } });
    }
  });
}

// Run stdio server only when executed directly
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  startServer();
}
