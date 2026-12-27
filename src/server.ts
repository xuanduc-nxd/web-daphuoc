import { createServer } from 'node:http';
import { handle } from './app.ts';

const port = Number(process.env.PORT || 10000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT không hợp lệ.');
}
createServer((req, res) => {
  void handle(req, res);
}).listen(port, '0.0.0.0', () => console.log(`CLB Golf Đa Phước listening on ${port}`));
