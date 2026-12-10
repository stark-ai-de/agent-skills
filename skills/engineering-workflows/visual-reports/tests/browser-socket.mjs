export const waitForBrowserSocket = async (socket) => {
  const ready = Promise.withResolvers();

  socket.addEventListener("open", ready.resolve, { once: true });
  socket.addEventListener("error", ready.reject, { once: true });
  await ready.promise;
  socket.removeEventListener("error", ready.reject);

  return socket;
};
