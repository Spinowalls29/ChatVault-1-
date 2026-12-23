# ChatVault (1)

## Product overview

ChatVault – AI Chat Exporter is a local-first Chrome extension for collecting, arranging, and downloading AI conversations. The MVP supports ChatGPT. The interface anticipates additional providers, but other providers are not implemented yet.

## User flow

1. Open ChatGPT and click the extension icon to open the Chrome side panel.
2. Turn on selection mode. ChatVault refreshes the active ChatGPT tab and replaces the sidebar chat row actions with selectable checkboxes.
3. Select conversations in the ChatGPT sidebar. The side panel shows the saved selection immediately.
4. Drag a selected row to reorder it, remove individual chats, clear the selection, or reset the order to the original selection order.
5. Download a ZIP containing numbered Markdown files and an index. Turning selection mode off keeps the selection saved.

## Interface

The side panel uses a near-black background, dark graphite surfaces, burgundy accents, light text, and bundled Inter typography. It includes a compact brand header, selection toggle, selected-chat count, draggable rows, a scrollable list with a fixed-size scrollbar handle, and a download footer. The provider picker shows ChatGPT and supports searching the available providers. Selection and ordering are stored locally in Chrome.

## Architecture

The extension uses Manifest V3 and plain HTML, CSS, and JavaScript. There is no build step, backend, or paid AI API.

- `manifest.json` declares the extension, permissions, content scripts, background worker, and side panel.
- `background.js` opens the side panel, coordinates selection mode and refreshes, and retrieves selected conversations using the signed-in ChatGPT session.
- `content.js` and `content.css` find chat links in the ChatGPT sidebar, add checkbox controls, hide the native row actions in selection mode, and keep controls working as the page changes.
- `popup.html`, `popup.css`, and `popup.js` implement the side panel, including selection management, ordering, scrolling, provider selection, and export.
- `assets/` contains the ChatGPT icon and the bundled Inter font and license.
- `README.md` explains installation and usage.

Selection state is stored in Chrome local storage. Each selected chat has an ID, title, and original selection order. The current list order can change independently. Reset Order restores the recorded selection order.

## Export behavior and limitations

The worker requests conversation data from ChatGPT using the active signed-in session. The session token is used for the request and is not intentionally persisted. The exporter follows the active conversation branch and converts supported visible messages to Markdown. It creates an uncompressed ZIP locally using a custom ZIP writer and CRC32 checksums.

Files are numbered in the chosen order, with an index included in the archive. The download is named `ChatVault-Export.zip`. Export stops if a conversation cannot be retrieved. Attachments and alternate branches are not fully exported, and very large exports may encounter browser limits. ChatGPT page structure and private endpoints can change, which may require maintenance.

## Local development

Load the project folder through Chrome's extensions page with Developer mode enabled and Load unpacked. After editing files, reload the extension and refresh ChatGPT as needed. Test selecting, deselecting, reordering, resetting, reopening the panel, and exporting a small set of chats.

The intended design is lightweight and local-first. Future provider support should be added one provider at a time, with its own selection and export handling. Keep saved selections across mode changes and avoid uploading private chat contents to third-party services.
