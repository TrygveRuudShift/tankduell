/// <reference types="vite/client" />
declare const __APP_VERSION__: string;
declare const __SIM_HASH__: string;
interface ImportMetaEnv {
  /** Address of the Claude page this build is for. Two devices then meet through that page. */
  readonly VITE_PAGE?: string;
}
