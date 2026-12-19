const globals = require("globals"),
  js = require("@eslint/js");
module.exports = [
  js.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    rules: { "no-unused-vars": ["error", { argsIgnorePattern: "^_" }] },
  },
  {
    files: ["test.js", "jornadas.js", "browser.cjs", "controls.cjs"],
    languageOptions: { globals: globals.browser },
  },
  { files: ["public/*.js"], languageOptions: { globals: globals.browser } },
];
