// Public API — importable as a library too
export { EthicalApiClient } from "./api-client.js";
export type { Annotation, AnalysisResult, UploadResult, LoginResult } from "./api-client.js";
export { loadConfig, saveGlobalConfig, isConfigured, CONFIG_DIR, CONFIG_FILE } from "./config.js";
export type { CliConfig } from "./config.js";
export { extractText } from "./extractor.js";
