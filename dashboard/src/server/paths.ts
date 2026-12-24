import path from "node:path";

/** The Python tool's folder: the parent of this app, or LEAD_HUNTER_DIR in tests. */
export const toolDir = () => path.resolve(process.env.LEAD_HUNTER_DIR ?? path.join(process.cwd(), ".."));

export const dbPath = () => path.join(toolDir(), "data", "leads.db");
export const configPath = () => path.join(toolDir(), "config.yaml");
export const pythonPath = () => path.join(toolDir(), ".venv", "bin", "python");
export const settingsPath = () => path.join(toolDir(), "data", "settings.json");
export const envPath = () => path.join(toolDir(), ".env");
