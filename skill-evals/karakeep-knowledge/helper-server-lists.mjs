export const handleLists = function handleLists({ req, res, parts, state, send }) {
  const { lists, members } = state;

  if (parts.length === 1) {
    return send({ lists });
  }

  if (parts.length === 2) {
    return send(
      lists.find((item) => item.id === parts[1]) || {},
      lists.some((item) => item.id === parts[1]) ? 200 : 404,
    );
  }

  if (parts[2] === "bookmarks" && req.method === "PUT") {
    const memberships = members.get(parts[3]) || new Set();
    memberships.add(parts[1]);
    members.set(parts[3], memberships);
    res.writeHead(204);

    return res.end();
  }

  return send({}, 404);
};
