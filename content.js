const BUTTON_ID = "cooltip-explain-btn";
const POPUP_ID = "cooltip-explain-popup";
const SELECTION_DELAY_MS = 3000;
const BUTTON_DISMISS_MS = 2000;

let selectionTimer = null;
let buttonDismissTimer = null;
let pendingSelection = null;
let shownSelectionSignature = "";
let isPopupPinned = false;
let nextRequestId = 1;
const dismissedRequestIds = new Set();

document.addEventListener("mouseup", scheduleExplainButton);
document.addEventListener("pointerup", scheduleExplainButton);
document.addEventListener("keyup", (event) => {
  if (event.key.startsWith("Arrow") || event.key === "Shift") {
    scheduleExplainButton(event);
  }
});

function scheduleExplainButton(event) {
  if (event && isCoolTipElement(event.target)) {
    return;
  }

  clearTimeout(selectionTimer);
  removeExplainButton();

  const selection = window.getSelection();
  const text = selection?.toString().trim();

  if (!selection || !text || selection.rangeCount === 0) {
    pendingSelection = null;
    shownSelectionSignature = "";
    return;
  }

  const range = selection.getRangeAt(0);
  const rect = getSelectionRect(range);

  if (!rect.width && !rect.height) {
    pendingSelection = null;
    return;
  }

  const signature = `${text}|${Math.round(rect.left)}|${Math.round(rect.top)}|${Math.round(rect.width)}|${Math.round(rect.height)}`;

  if (signature === shownSelectionSignature) {
    return;
  }

  pendingSelection = {
    text,
    x: rect.left + window.scrollX,
    y: rect.bottom + window.scrollY + 8,
    signature
  };

  selectionTimer = setTimeout(() => {
    if (pendingSelection) {
      showExplainButton(pendingSelection);
    }
  }, SELECTION_DELAY_MS);
}

document.addEventListener("mousedown", (event) => {
  if (isCoolTipElement(event.target)) {
    return;
  }

  removeExplainButton();

  if (!isPopupPinned) {
    removePopup();
  }
});

chrome.runtime.onMessage.addListener((message) => {
  if (message.type !== "COOLTIP_EXPLANATION") {
    return;
  }

  if (message.requestId && dismissedRequestIds.has(message.requestId)) {
    dismissedRequestIds.delete(message.requestId);
    return;
  }

  removeExplainButton();

  if (message.error) {
    showPopup("Could not explain selection", message.error, {
      requestId: message.requestId
    });
    return;
  }

  showPopup("Explanation", message.text || "No explanation returned.", {
    requestId: message.requestId
  });
});

function showExplainButton(selection) {
  removeExplainButton();
  shownSelectionSignature = selection.signature;

  const button = document.createElement("button");
  button.id = BUTTON_ID;
  button.type = "button";
  button.textContent = "i";
  button.setAttribute("aria-label", "Explain selected text");
  button.title = "Explain selected text";

  Object.assign(button.style, {
    position: "absolute",
    left: `${clamp(selection.x, window.scrollX + 8, window.scrollX + window.innerWidth - 34)}px`,
    top: `${selection.y}px`,
    zIndex: "2147483647",
    width: "26px",
    height: "26px",
    padding: "0",
    border: "1px solid rgba(37, 99, 235, 0.28)",
    borderRadius: "999px",
    background: "linear-gradient(180deg, #eff6ff, #dbeafe)",
    color: "#1d4ed8",
    font: "700 15px/1 Georgia, ui-serif, serif",
    boxShadow: "0 8px 22px rgba(15, 23, 42, 0.18)",
    cursor: "pointer",
    textAlign: "center",
    opacity: "0",
    transform: "scale(0.92)",
    transition: "opacity 160ms ease, transform 160ms ease"
  });

  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();

    clearTimeout(buttonDismissTimer);
    removeExplainButton();

    const requestId = `cooltip-${Date.now()}-${nextRequestId++}`;
    showPopup("Explanation", "Explaining...", {
      loading: true,
      requestId
    });

    chrome.runtime.sendMessage({
      type: "COOLTIP_EXPLAIN_SELECTION",
      requestId,
      text: selection.text
    });
  });

  (document.body || document.documentElement).appendChild(button);
  requestAnimationFrame(() => {
    button.style.opacity = "1";
    button.style.transform = "scale(1)";
  });

  buttonDismissTimer = setTimeout(() => {
    if (document.getElementById(BUTTON_ID) === button) {
      dismissExplainButton(button);
      pendingSelection = null;
    }
  }, BUTTON_DISMISS_MS);
}

function showPopup(title, text, options = {}) {
  const popup = getOrCreatePopup(title);
  const entries = popup.querySelector("[data-cooltip-entries]");
  const existingEntry = options.requestId
    ? entries.querySelector(`[data-request-id="${escapeAttributeValue(options.requestId)}"]`)
    : null;

  if (!isPopupPinned && !existingEntry) {
    entries.replaceChildren();
  }

  const entry = existingEntry || createPopupEntry(options.requestId);
  entry.replaceChildren();

  const entryTitle = document.createElement("strong");
  entryTitle.textContent = title;
  Object.assign(entryTitle.style, {
    display: "block",
    marginBottom: "6px",
    color: "#f8fafc"
  });

  const body = document.createElement("div");
  body.className = "cooltip-popup-body";
  body.style.overflowWrap = "anywhere";

  if (options.loading) {
    body.append(createLoadingIndicator(text));
  } else {
    renderMarkdown(body, text);
  }

  entry.append(entryTitle, body);

  if (!existingEntry) {
    entries.appendChild(entry);
  }

  entries.scrollTop = entries.scrollHeight;
}

function getOrCreatePopup(title) {
  const existing = document.getElementById(POPUP_ID);

  if (existing) {
    existing.setAttribute("aria-label", title);
    return existing;
  }

  const popup = document.createElement("section");
  popup.id = POPUP_ID;
  popup.setAttribute("role", "dialog");
  popup.setAttribute("aria-label", title);

  const header = document.createElement("div");
  Object.assign(header.style, {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    marginBottom: "12px",
    paddingBottom: "10px",
    borderBottom: "1px solid rgba(148, 163, 184, 0.22)"
  });

  const heading = document.createElement("strong");
  heading.textContent = "CoolTip";
  Object.assign(heading.style, {
    color: "#f8fafc",
    fontSize: "14px"
  });

  const controls = document.createElement("div");
  Object.assign(controls.style, {
    display: "flex",
    alignItems: "center",
    gap: "6px"
  });

  const pinButton = createPopupIconButton("Pin explanation popup", "Pin");
  pinButton.dataset.cooltipPin = "true";
  updatePinButton(pinButton);
  pinButton.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    isPopupPinned = !isPopupPinned;
    updatePinButton(pinButton);
  });

  const closeButton = createPopupIconButton("Close explanation", "x");
  closeButton.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    isPopupPinned = false;
    removePopup();
  });

  const entries = document.createElement("div");
  entries.dataset.cooltipEntries = "true";
  entries.className = "cooltip-hidden-scrollbar";
  Object.assign(entries.style, {
    maxHeight: "min(560px, calc(100vh - 116px))",
    overflow: "auto",
    paddingRight: "2px"
  });

  controls.append(pinButton, closeButton);
  header.append(heading, controls);
  popup.append(header, entries);

  Object.assign(popup.style, {
    position: "fixed",
    top: "20px",
    right: "20px",
    width: "min(460px, calc(100vw - 40px))",
    maxHeight: "min(660px, calc(100vh - 40px))",
    overflow: "hidden",
    boxSizing: "border-box",
    background: "#111827",
    color: "#e5e7eb",
    border: "1px solid rgba(148, 163, 184, 0.28)",
    padding: "14px",
    zIndex: "2147483647",
    borderRadius: "10px",
    boxShadow: "0 22px 55px rgba(0, 0, 0, 0.42)",
    font: "14px/1.45 system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
  });

  ensurePopupStyles();
  (document.body || document.documentElement).appendChild(popup);
  return popup;
}

function createPopupEntry(requestId) {
  const entry = document.createElement("article");

  if (requestId) {
    entry.dataset.requestId = requestId;
  }

  Object.assign(entry.style, {
    background: "#1f2937",
    border: "1px solid rgba(148, 163, 184, 0.18)",
    borderRadius: "8px",
    padding: "12px",
    marginBottom: "10px"
  });

  return entry;
}

function createPopupIconButton(label, text) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.setAttribute("aria-label", label);
  button.title = label;
  Object.assign(button.style, {
    width: "28px",
    height: "28px",
    border: "1px solid rgba(148, 163, 184, 0.24)",
    borderRadius: "6px",
    background: "#243244",
    color: "#e5e7eb",
    cursor: "pointer",
    font: "700 13px/1 system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
    padding: "0"
  });
  return button;
}

function updatePinButton(button) {
  button.textContent = isPopupPinned ? "Pinned" : "Pin";
  button.setAttribute("aria-pressed", String(isPopupPinned));
  button.style.width = isPopupPinned ? "58px" : "34px";
  button.style.background = isPopupPinned ? "#1d4ed8" : "#243244";
  button.style.borderColor = isPopupPinned ? "#60a5fa" : "rgba(148, 163, 184, 0.24)";
  button.style.color = isPopupPinned ? "#ffffff" : "#e5e7eb";
}

function createLoadingIndicator(text) {
  const wrapper = document.createElement("div");
  Object.assign(wrapper.style, {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    color: "#cbd5e1"
  });

  const spinner = document.createElement("span");
  Object.assign(spinner.style, {
    width: "14px",
    height: "14px",
    border: "2px solid #bfdbfe",
    borderTopColor: "#2563eb",
    borderRadius: "999px",
    display: "inline-block",
    animation: "cooltip-spin 0.8s linear infinite",
    flex: "0 0 auto"
  });

  ensureSpinStyles();

  const label = document.createElement("span");
  label.textContent = text;

  wrapper.append(spinner, label);
  return wrapper;
}

function renderMarkdown(container, markdown) {
  const lines = String(markdown || "").split(/\r?\n/);
  let paragraph = [];
  let list = null;
  let codeBlock = null;
  let codeLanguage = "";

  const flushParagraph = () => {
    if (!paragraph.length) {
      return;
    }

    const paragraphNode = document.createElement("p");
    appendInlineMarkdown(paragraphNode, paragraph.join(" "));
    container.appendChild(paragraphNode);
    paragraph = [];
  };

  const flushList = () => {
    if (list) {
      container.appendChild(list);
      list = null;
    }
  };

  const flushCodeBlock = () => {
    if (!codeBlock) {
      return;
    }

    const pre = document.createElement("pre");
    const code = document.createElement("code");
    code.textContent = codeBlock.join("\n");

    if (codeLanguage) {
      code.dataset.language = codeLanguage;
    }

    pre.appendChild(code);
    container.appendChild(pre);
    codeBlock = null;
    codeLanguage = "";
  };

  lines.forEach((line) => {
    const fence = line.match(/^```([a-z0-9_-]*)\s*$/i);

    if (fence) {
      if (codeBlock) {
        flushCodeBlock();
      } else {
        flushParagraph();
        flushList();
        codeBlock = [];
        codeLanguage = fence[1] || "";
      }
      return;
    }

    if (codeBlock) {
      codeBlock.push(line);
      return;
    }

    if (!line.trim()) {
      flushParagraph();
      flushList();
      return;
    }

    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      flushList();

      const headingNode = document.createElement(`h${heading[1].length + 2}`);
      appendInlineMarkdown(headingNode, heading[2]);
      container.appendChild(headingNode);
      return;
    }

    const listItem = line.match(/^\s*[-*]\s+(.+)$/);
    if (listItem) {
      flushParagraph();

      if (!list || list.tagName !== "UL") {
        flushList();
        list = document.createElement("ul");
      }

      const item = document.createElement("li");
      appendInlineMarkdown(item, listItem[1]);
      list.appendChild(item);
      return;
    }

    const numberedItem = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (numberedItem) {
      flushParagraph();

      if (!list || list.tagName !== "OL") {
        flushList();
        list = document.createElement("ol");
      }

      const item = document.createElement("li");
      appendInlineMarkdown(item, numberedItem[1]);
      list.appendChild(item);
      return;
    }

    paragraph.push(line.trim());
  });

  flushCodeBlock();
  flushParagraph();
  flushList();
  styleMarkdown(container);
}

function appendInlineMarkdown(parent, text) {
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\))/g;
  let lastIndex = 0;
  let match;

  while ((match = pattern.exec(text))) {
    appendText(parent, text.slice(lastIndex, match.index));

    const token = match[0];

    if (token.startsWith("**")) {
      const strong = document.createElement("strong");
      strong.textContent = token.slice(2, -2);
      parent.appendChild(strong);
    } else if (token.startsWith("*")) {
      const emphasis = document.createElement("em");
      emphasis.textContent = token.slice(1, -1);
      parent.appendChild(emphasis);
    } else if (token.startsWith("`")) {
      const code = document.createElement("code");
      code.textContent = token.slice(1, -1);
      parent.appendChild(code);
    } else {
      const link = document.createElement("a");
      link.textContent = match[2];
      link.href = match[3];
      link.target = "_blank";
      link.rel = "noreferrer noopener";
      parent.appendChild(link);
    }

    lastIndex = pattern.lastIndex;
  }

  appendText(parent, text.slice(lastIndex));
}

function appendText(parent, text) {
  if (text) {
    parent.appendChild(document.createTextNode(text));
  }
}

function styleMarkdown(container) {
  container.querySelectorAll("p").forEach((node) => {
    node.style.margin = "0 0 10px";
    node.style.color = "#e5e7eb";
  });

  container.querySelectorAll("h3, h4, h5").forEach((node) => {
    Object.assign(node.style, {
      margin: "12px 0 6px",
      fontSize: node.tagName === "H3" ? "16px" : "14px",
      lineHeight: "1.25",
      color: "#f8fafc"
    });
  });

  container.querySelectorAll("ul, ol").forEach((node) => {
    Object.assign(node.style, {
      margin: "0 0 10px 20px",
      padding: "0"
    });
  });

  container.querySelectorAll("li").forEach((node) => {
    node.style.margin = "0 0 4px";
    node.style.color = "#e5e7eb";
  });

  container.querySelectorAll("pre").forEach((node) => {
    Object.assign(node.style, {
      margin: "10px 0",
      padding: "10px",
      overflow: "auto",
      borderRadius: "6px",
      background: "#0f172a",
      border: "1px solid rgba(148, 163, 184, 0.18)"
    });
  });

  container.querySelectorAll("code").forEach((node) => {
    Object.assign(node.style, {
      font: "12px/1.45 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
      background: node.parentElement?.tagName === "PRE" ? "transparent" : "#111827",
      color: "#bfdbfe",
      padding: node.parentElement?.tagName === "PRE" ? "0" : "1px 4px",
      borderRadius: "4px"
    });
  });

  container.querySelectorAll("a").forEach((node) => {
    Object.assign(node.style, {
      color: "#93c5fd",
      textDecoration: "underline"
    });
  });
}

function ensurePopupStyles() {
  if (document.getElementById("cooltip-popup-style")) {
    return;
  }

  const style = document.createElement("style");
  style.id = "cooltip-popup-style";
  style.textContent = `
    .cooltip-hidden-scrollbar {
      scrollbar-width: none;
      -ms-overflow-style: none;
    }

    .cooltip-hidden-scrollbar::-webkit-scrollbar {
      width: 0;
      height: 0;
    }
  `;
  (document.head || document.documentElement).appendChild(style);
}

function ensureSpinStyles() {
  if (document.getElementById("cooltip-spin-style")) {
    return;
  }

  const style = document.createElement("style");
  style.id = "cooltip-spin-style";
  style.textContent = "@keyframes cooltip-spin { to { transform: rotate(360deg); } }";
  (document.head || document.documentElement).appendChild(style);
}

function getSelectionRect(range) {
  const rects = Array.from(range.getClientRects()).filter((rect) => rect.width || rect.height);
  return rects.at(-1) || range.getBoundingClientRect();
}

function clamp(value, min, max) {
  if (max < min) {
    return min;
  }

  return Math.min(Math.max(value, min), max);
}

function isCoolTipElement(target) {
  const explainButton = document.getElementById(BUTTON_ID);
  const popup = document.getElementById(POPUP_ID);

  return Boolean(explainButton?.contains(target) || popup?.contains(target));
}

function removeExplainButton() {
  clearTimeout(buttonDismissTimer);
  document.getElementById(BUTTON_ID)?.remove();
}

function removePopup() {
  document
    .getElementById(POPUP_ID)
    ?.querySelectorAll("[data-request-id]")
    .forEach((entry) => {
      if (entry.dataset.requestId) {
        dismissedRequestIds.add(entry.dataset.requestId);
      }
    });

  isPopupPinned = false;
  document.getElementById(POPUP_ID)?.remove();
}

function dismissExplainButton(button) {
  clearTimeout(buttonDismissTimer);
  button.style.opacity = "0";
  button.style.transform = "scale(0.92)";
  setTimeout(() => {
    if (document.getElementById(BUTTON_ID) === button) {
      button.remove();
    }
  }, 180);
}

function escapeAttributeValue(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}
