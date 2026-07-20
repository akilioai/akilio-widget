/// <reference types="vite/client" />

declare module '*?inline' {
  const content: string;
  export default content;
}

interface ImportMetaEnv {
  readonly VITE_AKILIO_API_BASE_URL?: string;
  readonly VITE_AKILIO_PROJECT_KEY?: string;
  readonly VITE_AKILIO_LOCALE?: string;
  readonly [key: string]: string | undefined;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
