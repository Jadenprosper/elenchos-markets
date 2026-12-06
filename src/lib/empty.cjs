module.exports = new Proxy(
  {},
  {
    get(_target, prop) {
      if (prop === "__esModule") return false;
      return () => {
        throw new Error(`${String(prop)} is not available in the browser`);
      };
    },
  },
);
