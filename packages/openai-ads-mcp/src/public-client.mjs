export const isPublicClient = (request, input, clients) =>
  clients.has(input.client_id) &&
  input.client_secret === undefined &&
  !request.headers.has("authorization");
