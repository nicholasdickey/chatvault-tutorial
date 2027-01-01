// Global Tailwind + base styles so the single-file bundle includes CSS.
import "./index.css";

import { app } from "./app-instance.js";
import { installHostTheme } from "./host-theme.js";
import { notifyFailure } from "./widget-failure.js";

const theme = installHostTheme(app);
window.addEventListener("error", (event) => notifyFailure(event.error, window.parent));
window.addEventListener("unhandledrejection", (event) => notifyFailure(event.reason, window.parent));
// Connect before mounting tool-calling UI, with theme handlers already active.
app.connect().then(() => {
  theme.refresh();
  import("./chat-vault/index.tsx");
});
