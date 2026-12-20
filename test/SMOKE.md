# Browser smoke test

Use a disposable SillyTavern profile with no model connection. Install a single copy of the extension and reload. Never commit downloaded cards, server logs, or user data as fixtures.

1. Open **Chub Import** on the welcome screen. Check the open-box shortcut in Character Management as well.
2. Paste one public Chub character link, a public Chub lorebook link and an unrelated URL on separate lines. Preview. Two items should be selectable; the unrelated URL should show an error. No cards or books should have been written yet.
3. Import the two items. Verify the card in Character Management and the standalone book in World Info.
4. Choose a folder containing a JSON character, a PNG character with an embedded book, a standalone World Info JSON with the same name as the embedded book, and an unrelated `.jsonl` file. Use different character names. Only three items should be offered. Import them.
5. Check that the standalone book keeps its name, that the embedded copy gets a numbered suffix, and that the PNG character is linked to the numbered copy. Verify the portrait and greeting. Reload and confirm the cards, books, and link persisted.
6. Select the same folder again. The existing names should be skipped and import disabled. Drop malformed JSON and a plain image into the dialog and confirm errors without library changes.
7. Check the dialog at a narrow viewport. Verify that it scrolls and can be closed. Confirm that no chat history was imported.
