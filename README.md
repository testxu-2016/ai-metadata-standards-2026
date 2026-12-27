# CleanMetadata MCP Server & 2026 AI Metadata Standards Reference (Zero-Upload, Local)

> Maintained by **[CleanMetadata.org](https://cleanmetadata.org/)** — 100% browser-local & local-disk zero-upload AI label & metadata workstation (11 formats, 0.00% pixel loss).

Unlike cloud-based metadata MCP servers that upload your unpublished client photos and videos to remote servers for $49/month, **`cleanmetadata-mcp`** runs **100% locally on your machine with zero external dependencies** (pure Node.js 18+ ESM) and automatically re-scans every cleaned output to verify `0` AI triggers remain.

- **Web Workstation (11 Formats — JPG/PNG/WebP/AVIF/HEIC/MP4/MOV/PDF/DOCX/XLSX/PPTX)**: [https://cleanmetadata.org/](https://cleanmetadata.org/)
- **Full Interactive Standards Matrix**: [https://cleanmetadata.org/ai-metadata-facts](https://cleanmetadata.org/ai-metadata-facts)
- **2026 6-AI × 5-Platform Field Test**: [https://cleanmetadata.org/research/2026-ai-label-platform-test](https://cleanmetadata.org/research/2026-ai-label-platform-test)
- **Free Browser-Local Checker (0 Uploads)**: [https://cleanmetadata.org/ai-metadata-checker](https://cleanmetadata.org/ai-metadata-checker)

---

## 1. Local Zero-Upload MCP Server (Claude Desktop, Cursor, VS Code, Claude Code)

### Why Local vs. Cloud Metadata MCP?

| Feature | `cleanmetadata-mcp` (This Repo) | Cloud Metadata MCP Tools |
|---|---|---|
| **Where files go** | **100% local disk / RAM (0 bytes uploaded)** | Uploaded to third-party servers |
| **Price** | **Free & MIT Open Source** | $49/month Business plan |
| **Pixel fidelity** | **0.000% loss** (preserves JPEG `APP2` ICC & PNG `iCCP`) | Often server re-packaged |
| **Post-clean proof** | **Automatic 100% output re-scan (`reScanVerified: true`)** | Varies |
| **Dependencies** | **Zero npm dependencies** (pure Node.js 18+) | API keys + remote SDK |

### Exposed MCP Tools

1. **`inspect_ai_metadata`** — Audits JPEG (`APP1` XMP/EXIF, `APP11` C2PA JUMBF, `COM`), PNG (`caBX`, `tEXt`, `iTXt`, `zTXt`, `eXIf`), and MP4/MOV (`uuid`, `meta`, `udta`) and returns an `instagramAiLabelRisk` verdict (`HIGH` / `LOW` / `NONE`).
2. **`strip_ai_metadata_lossless`** — Losslessly removes AI provenance, C2PA, XMP, EXIF, GPS, and prompt segments without touching pixel data or ICC color profiles, writes `<name>-clean.<ext>` next to the original, and re-scans the cleaned copy (`reScanVerified: true`, `aiTriggersAfter: 0`).
3. **`scan_directory_ai_labels`** — Scans up to 100 files in any local folder and flags every asset at risk of receiving Instagram / TikTok "AI Info" badges.

### Setup in Claude Desktop / Cursor / Claude Code

Clone once (zero `npm install` needed):

```bash
git clone https://github.com/testxu-2016/ai-metadata-standards-2026.git
```

Add to your MCP config (`claude_desktop_config.json` or `.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "cleanmetadata-local": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/TO/ai-metadata-standards-2026/mcp-server.mjs"]
    }
  }
}
```

Example prompts for Claude / Cursor:
- *"Scan my `~/Desktop/client-export` folder for Instagram AI Info triggers using `scan_directory_ai_labels`."*
- *"Inspect `hero.jpg` with `inspect_ai_metadata` and strip all C2PA and IPTC AI tags losslessly."*

---

## 2. Where AI Labels Actually Live (Container Bytes vs. Pixels)

| Generator / Editor | Primary Metadata Headers Written | Container Location | Removable Losslessly? |
|---|---|---|---|
| **OpenAI ChatGPT / DALL-E** | C2PA JUMBF + IPTC `trainedAlgorithmicMedia` | JPEG `APP11`, PNG `caBX` | Yes (0.00% pixel diff) |
| **Adobe Lightroom / Photoshop (Gen Remove/Fill)** | IPTC `compositeWithTrainedAlgorithmicMedia` + C2PA | JPEG `APP1` XMP, `APP11` | Yes (0.00% pixel diff) |
| **Midjourney / ComfyUI / SD** | Full prompt, negative prompt, seed, workflow JSON | PNG `tEXt` / `iTXt` / `zTXt` | Yes (preserves RGBA alpha) |
| **Sora / Runway / CapCut MP4** | C2PA UUID box (`d8fec3d6-1b0e-483c-9297-5828877ec481`), `udta` | ISO-BMFF top-level `uuid` / `moov` | Yes (zero video re-encode) |
| **Google Gemini / Imagen** | XMP `Made with Google AI` + C2PA **AND** pixel **SynthID** | `APP1` XMP (headers) + pixel frequencies | **Headers: Yes / Pixel SynthID: No guaranteed removal** |

---

## 3. Standalone CLI Usage (Zero Dependencies, Node 18+)

```bash
node inspect-c2pa.mjs /path/to/photo.jpg
node inspect-c2pa.mjs /path/to/midjourney.png
node inspect-c2pa.mjs /path/to/video.mp4
```

Need HEIC, AVIF, WebP, PDF, DOCX, XLSX, or PPTX local cleaning in the browser? Use the free zero-upload workstation at **[https://cleanmetadata.org/](https://cleanmetadata.org/)**.

## License

MIT — see [LICENSE](./LICENSE).
