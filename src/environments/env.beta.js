// @ts-check
// Local development against the beta backend.
// Selected by `pnpm start-beta` via scripts/use-env.mjs.
/** @type {import("./environment-type").Environment} */
globalThis.ENV = {
  initialUrl: "",
  apiBaseUrl: "https://beta.avalanche.report/api/",
  textcatUrl: "https://beta.avalanche.report/textcat-ng/",
  awsomeConfigUrl: "https://models.awsome.alpsolut.eu/dcfg/awsome.json",
  avyrefUrl: "https://avyref-a2d5d7.gitlab.io/",
  headerBgColor: "#839194",
  faviconPath: "assets/img/admin-favicon-beta.ico",
  logoPath: "assets/img/admin-logo-beta.svg",
};
