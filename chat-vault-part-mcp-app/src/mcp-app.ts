// Global Tailwind + base styles so the single-file bundle includes CSS.
import "./index.css";

import { app } from "./app-instance.js";
import { installHostTheme } from "./host-theme.js";

const theme = installHostTheme(app);
// Connect before mounting tool-calling UI, with theme handlers already active.
app.connect().then(() => {
  theme.refresh();
  import("./chat-vault/index.tsx");
});
