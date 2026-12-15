export const ownerSetup = new URLSearchParams(location.search).get("setup") === "google";
export const siteConfig = fetch("./api/config", {cache:"no-store"})
  .then(response => response.ok ? response.json() : {})
  .then(data => /^[\w.-]+\.apps\.googleusercontent\.com$/.test(data.googleClientId) ? data.googleClientId : "")
  .catch(() => "");
