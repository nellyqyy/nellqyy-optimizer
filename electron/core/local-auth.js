const localUser = Object.freeze({
  id: "local",
  username: "Local player",
  avatar: "",
});
const unavailable = async () => {
  throw new Error("This feature requires a configured account service.");
};

export function createLocalAuth(version) {
  return {
    restore: async () => ({ user: { ...localUser } }),
    start: unavailable,
    account: async () => ({
      user: { ...localUser },
      licence: null,
      local: true,
    }),
    minimumVersion: async () => version,
    status: () => ({
      state: "verified",
      message: "Standalone mode",
      retryAt: 0,
    }),
    logout: async () => ({ success: true }),
    assertAuthorized: async () => {},
    assertSession: async () => {},
    community: unavailable,
    sendFeedback: unavailable,
    reportSecurityEvent: async () => {},
    stop() {},
  };
}
