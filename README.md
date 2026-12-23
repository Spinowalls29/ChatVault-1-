# ChatVault – AI Chat Exporter

ChatVault lets you select ChatGPT conversations in the sidebar, arrange them in Chrome's side panel, and download a ZIP of Markdown files. ChatGPT is the currently supported platform.

## Load in Chrome

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and select this folder.
3. Open or refresh `https://chatgpt.com` while signed in.
4. Click the extension to open its side panel, enable selection mode, then select chats in the ChatGPT sidebar. Turning selection mode on refreshes ChatGPT once.
5. Drag a selected chat's name or handle to move the entire row. The new order saves when you drop it. You can also use Alt + Up/Down on a focused row to reorder it.

The panel stays open while you interact with ChatGPT. Use Chrome's close button to dismiss it. Saved selections and their order survive closing the panel and switching selection mode off.

Selections are stored in Chrome locally. Export requests go to ChatGPT using your signed-in session. No external service is used. The ZIP contains text from the currently active conversation branch. Attachments and alternate branches are not included.

## Limitations

ChatGPT's sidebar and conversation endpoints are undocumented and can change. The extension only discovers rows currently present in the sidebar, so scroll to load older chats. Shared links, archived chats and other views are not supported. Large exports may hit Chrome's data URL or service worker limits. Export stops on a retrieval error to avoid silently incomplete ZIPs.
