/**
 * Loaded into the server the contract starts: each visitor of a test has an address of their own (`x-visitor`), as they would
 * on the internet. Adminium counts what one address does in an hour, and every test comes from this one machine.
 */
import http from "node:http";

const emit = http.Server.prototype.emit;
http.Server.prototype.emit = function (event, ...args) {
  const from = event === "request" ? args[0]?.headers?.["x-visitor"] : undefined;
  if (typeof from === "string") Object.defineProperty(args[0].socket, "remoteAddress", { value: from, configurable: true });
  else if (event === "request" && args[0]?.socket !== undefined) delete args[0].socket.remoteAddress;
  return emit.call(this, event, ...args);
};
