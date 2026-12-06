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

    /* Floating Chat Button - Modern Style */
    .tc-chat-button {
      width: 62px;
      height: 62px;
      border-radius: 50%;
      background: linear-gradient(135deg, #2563EB 0%, #4F46E5 55%, #7C3AED 100%);
      box-shadow: 0 12px 32px rgba(37, 99, 235, 0.38), 0 4px 12px rgba(15, 23, 42, 0.18), inset 0 1px 1px rgba(255, 255, 255, 0.35);
      border: 2px solid rgba(255, 255, 255, 0.25);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #ffffff;
      outline: none;
      transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.25s ease, background 0.25s ease;
      position: relative;
    }

    .tc-chat-button::before {
      content: "";
      position: absolute;
      inset: -4px;
      border-radius: 50%;
      background: linear-gradient(135deg, rgba(37, 99, 235, 0.45), rgba(124, 58, 237, 0.45));
      z-index: -1;
      opacity: 0.6;
      animation: tc-pulse 2.6s cubic-bezier(0.4, 0, 0.6, 1) infinite;
    }

    .tc-widget-container.tc-open .tc-chat-button::before {
      animation: none;
      opacity: 0;
    }

    @keyframes tc-pulse {
      0%, 100% {
        transform: scale(1);
        opacity: 0.55;
      }
      50% {
        transform: scale(1.16);
        opacity: 0;
      }
    }

    .tc-chat-button:hover {
      transform: translateY(-3px) scale(1.06);
      box-shadow: 0 16px 36px rgba(37, 99, 235, 0.48), 0 6px 16px rgba(15, 23, 42, 0.22), inset 0 1px 1px rgba(255, 255, 255, 0.45);
    }

    .tc-chat-button:active {
      transform: scale(0.95);
    }

    .tc-status-dot {
      position: absolute;
      top: 2px;
      right: 2px;
      width: 13px;
      height: 13px;
      border-radius: 50%;
      background: #10B981;
      border: 2.5px solid #ffffff;
      box-shadow: 0 2px 6px rgba(16, 185, 129, 0.5);
      transition: opacity 0.2s ease, transform 0.2s ease;
    }

    .tc-widget-container.tc-open .tc-status-dot {
      opacity: 0;
      transform: scale(0);
    }

    .tc-chat-tooltip {
      position: absolute;
      right: 74px;
      top: 50%;
      transform: translateY(-50%) translateX(8px);
      background: rgba(15, 23, 42, 0.92);
      backdrop-filter: blur(8px);
      color: #ffffff;
      font-size: 13px;
      font-weight: 600;
      padding: 8px 14px;
      border-radius: 12px;
      white-space: nowrap;
      box-shadow: 0 8px 20px rgba(15, 23, 42, 0.2);
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.22s ease, transform 0.22s ease;
    }

    .tc-widget-container:not(.tc-open) .tc-chat-button:hover + .tc-chat-tooltip {
      opacity: 1;
      transform: translateY(-50%) translateX(0);
    }

    .tc-chat-button svg {
      width: 30px;
      height: 30px;
      transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.2s ease;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.9;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .tc-chat-button:hover .tc-icon-chat {
      transform: rotate(-6deg) scale(1.06);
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

  // Robot Icon
  var iconChat = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  iconChat.setAttribute("class", "tc-icon-chat");
  iconChat.setAttribute("viewBox", "0 0 24 24");
  iconChat.innerHTML =
    '<path d="M12 8V4H8"></path>' +
    '<circle cx="8" cy="4" r="1" fill="currentColor" stroke="none"></circle>' +
    '<rect width="16" height="12" x="4" y="8" rx="3"></rect>' +
    '<path d="M2 14h2"></path>' +
    '<path d="M20 14h2"></path>' +
    '<circle cx="9.5" cy="13.5" r="1.2" fill="currentColor" stroke="none"></circle>' +
    '<circle cx="14.5" cy="13.5" r="1.2" fill="currentColor" stroke="none"></circle>' +
    '<path d="M9.5 17h5"></path>';

  // Close X Icon
  var iconClose = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  iconClose.setAttribute("class", "tc-icon-close");
  iconClose.setAttribute("viewBox", "0 0 24 24");
  iconClose.innerHTML =
    '<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>';

  // Online Status Dot
  var statusDot = document.createElement("span");
  statusDot.className = "tc-status-dot";

  // Hover Tooltip
  var tooltip = document.createElement("div");
  tooltip.className = "tc-chat-tooltip";
  tooltip.textContent = "Chat with us";

  button.appendChild(iconChat);
  button.appendChild(iconClose);
  button.appendChild(statusDot);

  container.appendChild(panel);
  container.appendChild(button);
  container.appendChild(tooltip);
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

