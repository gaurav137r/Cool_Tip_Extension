try {
  importScripts("config.js");
} catch (error) {
  console.warn("CoolTip config.js is missing. Copy config.example.js to config.js and add your API key.");
}

const MENU_ID = "cooltip-explain-selection";
const OPENAI_MODEL = "gpt-4.1-mini";
const GROQ_MODEL = "llama-3.1-8b-instant";
const CHAT_PROMPT = "Explain selected text clearly and simply. Keep the answer concise and useful.";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: "Explain Selection",
    contexts: ["selection"]
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID || !tab?.id) {
    return;
  }

  explainSelection(info.selectionText, tab.id, null);
});

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.type !== "COOLTIP_EXPLAIN_SELECTION" || !sender.tab?.id) {
    return;
  }

  explainSelection(message.text, sender.tab.id, message.requestId);
});

async function explainSelection(text, tabId, requestId) {
  try {
    const explanation = await fetchExplanation(text);

    sendToTab(tabId, {
      type: "COOLTIP_EXPLANATION",
      requestId,
      text: explanation
    });
  } catch (error) {
    sendToTab(tabId, {
      type: "COOLTIP_EXPLANATION",
      requestId,
      error: error.message || "Something went wrong while explaining the selection."
    });
  }
}

async function fetchExplanation(text) {
  const selectedText = String(text || "").trim();

  if (!selectedText) {
    throw new Error("No selected text was found.");
  }

  const openAiKey = cleanKey(globalThis.OPENAI_API_KEY);
  const groqKey = cleanKey(globalThis.GROQ_API_KEY);
  const errors = [];

  if (groqKey) {
    try {
      return await requestChatCompletion({
        provider: "Groq",
        endpoint: "https://api.groq.com/openai/v1/chat/completions",
        apiKey: groqKey,
        model: GROQ_MODEL,
        text: selectedText
      });
    } catch (error) {
      errors.push(error.message);
    }
  } else {
    errors.push("Groq API key is missing.");
  }

  if (openAiKey) {
    try {
      return await requestChatCompletion({
        provider: "OpenAI",
        endpoint: "https://api.openai.com/v1/chat/completions",
        apiKey: openAiKey,
        model: OPENAI_MODEL,
        text: selectedText
      });
    } catch (error) {
      errors.push(error.message);
    }
  } else {
    errors.push("OpenAI API key is missing.");
  }

  throw new Error(errors.join(" "));
}

async function requestChatCompletion({ provider, endpoint, apiKey, model, text }) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "system",
          content: CHAT_PROMPT
        },
        {
          role: "user",
          content: text
        }
      ]
    })
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message = data.error?.message || `${provider} request failed with HTTP ${response.status}.`;
    const error = new Error(`${provider}: ${message}`);
    error.status = response.status;
    error.provider = provider;
    throw error;
  }

  const explanation = data.choices?.[0]?.message?.content?.trim();

  if (!explanation) {
    throw new Error(`${provider} returned an empty explanation.`);
  }

  return explanation;
}

function cleanKey(key) {
  const value = String(key || "").trim();
  return value && value !== "PASTE_YOUR_KEY_HERE" ? value : "";
}

function sendToTab(tabId, message) {
  chrome.tabs.sendMessage(tabId, message, () => {
    void chrome.runtime.lastError;
  });
}
