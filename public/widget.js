(function () {
  "use strict";

  // Prevent multiple initializations
  if (window.__TENANT_CHATBOT_INITIALIZED__) return;
  window.__TENANT_CHATBOT_INITIALIZED__ = true;

  // 1. Locate current script element and extract data-company-key
  var scriptElement =
    document.currentScript ||
    document.querySelector("script[data-company-key]");

  if (!scriptElement) {
    console.error(
      "[Chatbot Widget] Missing script element with data-company-key."
    );
    return;
  }

  var companyKey = scriptElement.getAttribute("data-company-key");
  if (!companyKey) {
    console.error(
      "[Chatbot Widget] Please provide data-company-key in the widget script tag."
    );
    return;
  }

  // Derive base URL of the chatbot app from the script's src
  var scriptSrc = scriptElement.getAttribute("src") || "";
  var appUrl = "";
  try {
    var parsedUrl = new URL(scriptSrc, window.location.href);
    appUrl = parsedUrl.origin;
  } catch (e) {
    appUrl = window.location.origin;
  }

  var widgetUrl = appUrl + "/widget/" + encodeURIComponent(companyKey);

  // 2. Inject Isolated Styles
  var style = document.createElement("style");
  style.id = "tenant-chatbot-widget-styles";
  style.textContent = `
    .tc-widget-container {
      position: fixed;
      bottom: 24px;
      right: 24px;
      z-index: 2147483647;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }

    /* Floating Chat Button */
    .tc-chat-button {
      width: 60px;
      height: 60px;
      border-radius: 50%;
      background: #2563EB;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18), 0 2px 6px rgba(0, 0, 0, 0.12);
      border: none;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #ffffff;
      outline: none;
      transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s ease;
      position: relative;
    }

    .tc-chat-button:hover {
      transform: scale(1.08);
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.24);
    }

    .tc-chat-button:active {
      transform: scale(0.96);
    }

    .tc-chat-button svg {
      width: 28px;
      height: 28px;
      transition: transform 0.25s ease, opacity 0.2s ease;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .tc-chat-button .tc-icon-close {
      display: none;
    }

    .tc-widget-container.tc-open .tc-chat-button .tc-icon-chat {
      display: none;
    }

    .tc-widget-container.tc-open .tc-chat-button .tc-icon-close {
      display: block;
    }

    /* Floating Chat Iframe Panel */
    .tc-chat-panel {
      position: fixed;
      bottom: 96px;
      right: 24px;
      width: 380px;
      height: 600px;
      max-height: calc(100vh - 120px);
      background: #ffffff;
      border-radius: 16px;
      box-shadow: 0 12px 40px rgba(0, 0, 0, 0.2), 0 4px 12px rgba(0, 0, 0, 0.08);
      overflow: hidden;
      opacity: 0;
      visibility: hidden;
      transform: translateY(20px) scale(0.95);
      transition: opacity 0.25s ease, transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), visibility 0.25s ease;
      z-index: 2147483647;
    }

    .tc-widget-container.tc-open .tc-chat-panel {
      opacity: 1;
      visibility: visible;
      transform: translateY(0) scale(1);
    }

    .tc-chat-iframe {
      width: 100%;
      height: 100%;
      border: none;
      display: block;
    }

    /* Responsive Mobile Layout */
    @media (max-width: 480px) {
      .tc-chat-panel {
        bottom: 0 !important;
        right: 0 !important;
        left: 0 !important;
        top: 0 !important;
        width: 100% !important;
        height: 100% !important;
        max-height: 100vh !important;
        border-radius: 0 !important;
      }
      .tc-widget-container.tc-open .tc-chat-button {
        display: none;
      }
    }
  `;
  document.head.appendChild(style);

  // 3. Create DOM Elements
  var container = document.createElement("div");
  container.className = "tc-widget-container";

  // Iframe Panel
  var panel = document.createElement("div");
  panel.className = "tc-chat-panel";

  var iframe = document.createElement("iframe");
  iframe.className = "tc-chat-iframe";
  iframe.title = "Customer Support FAQ Chatbot";
  iframe.src = widgetUrl;
  iframe.setAttribute("allow", "clipboard-write");
  panel.appendChild(iframe);

  // Launcher Button
  var button = document.createElement("button");
  button.className = "tc-chat-button";
  button.setAttribute("aria-label", "Open support chat");

  // Chat Bubble Icon
  var iconChat = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  iconChat.setAttribute("class", "tc-icon-chat");
  iconChat.setAttribute("viewBox", "0 0 24 24");
  iconChat.innerHTML =
    '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>';

  // Close X Icon
  var iconClose = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  iconClose.setAttribute("class", "tc-icon-close");
  iconClose.setAttribute("viewBox", "0 0 24 24");
  iconClose.innerHTML =
    '<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>';

  button.appendChild(iconChat);
  button.appendChild(iconClose);

  container.appendChild(panel);
  container.appendChild(button);
  document.body.appendChild(container);

  // 4. Toggle Open / Close
  var isOpen = false;
  function toggleChat(forceState) {
    isOpen = typeof forceState === "boolean" ? forceState : !isOpen;
    if (isOpen) {
      container.classList.add("tc-open");
      button.setAttribute("aria-label", "Close support chat");
    } else {
      container.classList.remove("tc-open");
      button.setAttribute("aria-label", "Open support chat");
    }
  }

  button.addEventListener("click", function (e) {
    e.stopPropagation();
    toggleChat();
  });

  // 5. Listen to postMessage from iframe (e.g. user clicked Close button inside widget)
  window.addEventListener("message", function (event) {
    if (event.data && event.data.type === "CHATBOT_CLOSE") {
      toggleChat(false);
    }
  });
})();

