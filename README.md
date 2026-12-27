# AI Metadata Standards 2026 — C2PA, IPTC, EXIF & SynthID Technical Reference

> Maintained by **[CleanMetadata.org](https://cleanmetadata.org/)** — 100% browser-local zero-upload AI label & metadata workstation (11 formats, 0.00% pixel loss).

This open-source technical reference provides reproducible CLI commands, byte-level container locations, and a zero-dependency Node.js binary inspector (`inspect-c2pa.mjs`) for auditing AI provenance headers across modern image and video exports.

- **Full Interactive Standards Matrix**: [https://cleanmetadata.org/ai-metadata-facts](https://cleanmetadata.org/ai-metadata-facts)
- **2026 6-AI × 5-Platform Field Test**: [https://cleanmetadata.org/research/2026-ai-label-platform-test](https://cleanmetadata.org/research/2026-ai-label-platform-test)
- **Free Browser-Local Checker (0 Uploads)**: [https://cleanmetadata.org/ai-metadata-checker](https://cleanmetadata.org/ai-metadata-checker)

## 1. Where AI Labels Actually Live (Container Bytes vs. Pixels)

| Generator / Editor | Primary Metadata Headers Written | Container Location | Removable Losslessly? |
|---|---|---|---|
| **OpenAI ChatGPT / DALL-E** | C2PA JUMBF + IPTC `trainedAlgorithmicMedia` | JPEG `APP11`, PNG `caBX` | Yes (0.00% pixel diff) |
| **Adobe Lightroom / Photoshop (Gen Remove/Fill)** | IPTC `compositeWithTrainedAlgorithmicMedia` + C2PA | JPEG `APP1` XMP, `APP11` | Yes (0.00% pixel diff) |
| **Midjourney / ComfyUI / SD** | Full prompt, negative prompt, seed, workflow JSON | PNG `tEXt` / `iTXt` / `zTXt` | Yes (preserves RGBA alpha) |
| **Sora / Runway / CapCut MP4** | C2PA UUID box (`d8fec3d6-1b0e-483c-9297-5828877ec481`), `udta` | ISO-BMFF top-level `uuid` / `moov` | Yes (zero video re-encode) |
| **Google Gemini / Imagen** | XMP `Made with Google AI` + C2PA **AND** pixel **SynthID** | `APP1` XMP (headers) + pixel frequencies | **Headers: Yes / Pixel SynthID: No guaranteed removal** |

## 2. Quick CLI Usage (Zero Dependencies, Node 18+)

```bash
node inspect-c2pa.mjs /path/to/photo.jpg
node inspect-c2pa.mjs /path/to/midjourney.png
node inspect-c2pa.mjs /path/to/video.mp4
```

## 3. ExifTool & FFmpeg Reference Comparison

```bash
# Lossless image header removal preserving ICC color profile:
exiftool -all= -tagsfromfile @ -icc_profile -overwrite_original photo.jpg

# Note on MP4 C2PA UUID boxes:
# `ffmpeg -i in.mp4 -map_metadata -1 -c copy out.mp4` often misses top-level ISO-BMFF `uuid` C2PA manifests.
# Inspect with `node inspect-c2pa.mjs out.mp4` or scrub locally in RAM at https://cleanmetadata.org/remove-ai-metadata-from-video
```

## License

MIT — see [LICENSE](./LICENSE).
