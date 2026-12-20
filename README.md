# Chub Import for SillyTavern

Import character cards and lorebooks in batches. Paste public Chub links, drop files, or choose a folder. Review the names and select what to import before anything is added to your library.

This is an independent, client-side [SillyTavern](https://github.com/SillyTavern/SillyTavern) extension. It uses SillyTavern’s existing import and World Info APIs. No separate downloader, build step, server plugin, Chub account, or model connection is required.

## Install

1. In SillyTavern, open **Extensions → Install extension**.
2. Paste this repository URL:

   ```text
   https://github.com/derekszen/SillyTavern-Chub-Import
   ```

3. Install, then reload the page. Choose **Chub Import** on the welcome screen or the **open box** button in Character Management.

Use the extension manager to update or remove the extension. Removing it does not delete imported cards or books. If you installed a manual copy earlier, move that copy outside your extensions directory first.

## Import

- **Links:** Paste one public character or lorebook link per line and choose **Preview links**. Short IDs such as `creator/character-slug` and `lorebooks/creator/book-slug` also work.
- **Files:** Drop character card PNGs or JSON files into the dialog, or click **Choose files**. Use the downloadable PNG card, not a screenshot or a saved preview image. JSON character exports do not include the PNG portrait.
- **Folders:** Click **Choose folder** to scan a directory and its subfolders for PNG and JSON files. Extract ZIP archives first.

Uncheck anything you don’t want, then click **Import selected**. Each row shows its own result. **Stop after this item** stops the batch without undoing completed items.

### What happens to your library?

- Cards and standalone lorebooks are checked separately by name, ignoring case and surrounding whitespace. An existing name or a repeated name in the batch is skipped, even if the content differs. This is not an update or sync tool.
- Standalone books go to **World Info**. They are not enabled globally. Embedded books are imported and linked to their new character. When a book name is taken, the embedded copy gets a suffix such as ` (2)`.
- If linking fails, the card may already be saved. Follow the row’s instructions to link the book manually or use **More → Import Card Lore**. Imports are not transactional. Back up your data before a large import and avoid simultaneous edits to the same library.
- Up to 150 items per batch, 32 MiB per file. Chat histories, account data, private links, galleries, collections, and ZIP archives are outside the scope of this extension.

### Privacy and troubleshooting

Local file previews parse files in your browser and check names against your SillyTavern server. Selected files are sent to that server on import. Previewing a link asks the server to fetch it from Chub; availability depends on the server’s network and Chub’s public API. If a link fails, try downloading the card PNG or SillyTavern-format lorebook JSON and importing that file instead.

The extension does not require credentials or call a model. Only import content you trust and have permission to use. Cards can include prompts, external references, and other extension-specific data. Review them before use.

## Development

Tested with SillyTavern **1.19.1** in Chromium. The extension runs directly from the repository root. To run the parser and validation tests with Node.js 22 or newer:

```sh
npm test
```

No package installation is needed. Test fixtures are generated in memory. For browser checks, see [the smoke test checklist](test/SMOKE.md).

## License

[MIT](LICENSE). This license covers the extension, not imported content. Not affiliated with Chub or SillyTavern.
