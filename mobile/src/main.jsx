import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
import { applyTheme } from "./tokens";
import { loadSettings } from "./settings";

// Apply the saved theme before the first paint, so a dark user never sees a
// white flash on a phone (where the whole screen is the app).
applyTheme(loadSettings().theme);

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
