const clients = new Set();

export function addClient(userId, res) {
  const client = { userId, res };
  clients.add(client);
  res.write('retry: 3000\n\n');
  const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 25000);
  res.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(client);
  });
}

export function emitToUsers(userIds, event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of clients) {
    if (userIds.includes(client.userId)) client.res.write(payload);
  }
}
