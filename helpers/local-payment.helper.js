const loopbackHosts = new Set(["localhost", "127.0.0.1", "::1"]);

function localPaymentEnabled(mode) {
  return mode === "mock" && process.env.NODE_ENV !== "production" &&
    loopbackHosts.has(process.env.HOST || "127.0.0.1");
}

function isLocalPaymentRequest(req) {
  return typeof req.hostname === "string" && loopbackHosts.has(req.hostname.replace(/^\[|\]$/g, ""));
}

module.exports = { localPaymentEnabled, isLocalPaymentRequest };
