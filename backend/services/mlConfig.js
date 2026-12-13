/**
 * Shared ML service URL normalization helper.
 * Handles whitespace, trailing slashes, and bare host:port values.
 */

function resolveMlServiceUrl() {
  const raw = (process.env.ML_SERVICE_URL || "http://localhost:8000")
    .trim()
    .replace(/\/+$/, "");
  return /^https?:\/\//i.test(raw) ? raw : `http://${raw}`;
}

module.exports = {
  ML_URL: resolveMlServiceUrl(),
  resolveMlServiceUrl,
};
