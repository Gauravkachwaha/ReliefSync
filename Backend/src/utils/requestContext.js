import { AsyncLocalStorage } from "node:async_hooks";

// Carries the current request id through async calls so deep services (the AI
// client, for example) can forward it without every function taking a param.
const storage = new AsyncLocalStorage();

export const runWithRequestId = (requestId, callback) => storage.run({ requestId }, callback);

export const getRequestId = () => storage.getStore()?.requestId;
