# External Source Snapshots

This folder stores local snapshots used to rebuild wordbooks and dictionary data.

## Layout

- `vendor/manifest.json`: source manifest for local snapshots
- `vendor/remix-words-funny/webp/`: webp images for OCR extraction
- `vendor/aictionary/dictionary/`: Aictionary/Open-Dictionary JSON files
- `normalized/remix_ocr_words.json`: OCR extraction result (generated)
- `normalized/merged_lexicon.json`: merged lexicon used by seed (generated)

## Workflow

1. Put local snapshots under `vendor/`.
2. Run `pnpm words:all`.
3. Run `pnpm prisma:seed`.
