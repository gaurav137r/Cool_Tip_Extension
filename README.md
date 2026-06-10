# CoolTip

CoolTip is a small Brave/Chromium extension that explains selected text with an AI model.

## Features

- Select text and wait about 3 seconds for a small info button to appear.
- Click the info button to explain the selected text.
- Right-click selected text and choose **Explain Selection** as an alternative.
- Shows a loading indicator while the explanation is being generated.
- Renders Markdown in the explanation box.
- Pin the explanation box to keep it open.
- When pinned, new explanations are added below previous ones.
- Click outside the box to close it when it is not pinned.
- Uses Groq first, then OpenAI as fallback.

## Setup

1. Download or clone this folder.
2. Copy `config.example.js` to `config.js` if `config.js` does not already exist.
3. Open `config.js`.
4. Add your API keys:

```js
globalThis.OPENAI_API_KEY = "PASTE_YOUR_KEY_HERE";
globalThis.GROQ_API_KEY = "PASTE_YOUR_KEY_HERE";
```

Groq is the primary provider, so add a Groq key at minimum.

## Load In Brave

1. Open Brave.
2. Go to `brave://extensions`.
3. Turn on **Developer mode**.
4. Click **Load unpacked**.
5. Select the CoolTip folder.
6. Reload any webpage where you want to use the extension.

## How To Use

1. Select text on a normal webpage.
2. Wait about 3 seconds.
3. Click the small info button near the selected text.
4. Read the explanation in the popup.
5. Use **Pin** if you want to keep the popup open for multiple explanations.

You can also select text, right-click it, and choose **Explain Selection**.

## Important Notes

- This is meant for personal/local use.
- Do not publish this extension with your API keys inside `config.js`.
- Browser extension files can be inspected, so public distribution should use a backend server to protect API keys.
- The extension will not run on protected browser pages like `brave://...`, `chrome://...`, extension pages, or the Chrome Web Store.
