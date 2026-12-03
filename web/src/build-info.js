// Version and build date, injected by Vite (`define`). Empty in tests or when not defined.
export const BUILD_INFO = {
  version: typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "",
  date: typeof __BUILD_DATE__ !== "undefined" ? __BUILD_DATE__ : "",
};
