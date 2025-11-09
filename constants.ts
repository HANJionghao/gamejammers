
import { Role } from './types';

export const ROLE_CONFIGS: Record<Role, { color: string; aicolor: string; }> = {
  [Role.USER]: { color: 'bg-blue-500', aicolor: 'text-blue-400' },
  [Role.ORCHESTRATOR]: { color: 'bg-purple-500', aicolor: 'text-purple-400' },
  [Role.PM]: { color: 'bg-green-500', aicolor: 'text-green-400' },
  [Role.DESIGNER]: { color: 'bg-yellow-500', aicolor: 'text-yellow-400' },
  [Role.PROGRAMMER]: { color: 'bg-red-500', aicolor: 'text-red-400' },
  [Role.ARTIST]: { color: 'bg-pink-500', aicolor: 'text-pink-400' },
};

export const INITIAL_GAME_CODE = {
    html: `<!DOCTYPE html>
<html>
<head>
  <title>Awaiting Game</title>
</head>
<body>
  <div class="container">
    <h1>Game Loading...</h1>
    <p>The AI team is working on it!</p>
  </div>
</body>
</html>`,
    css: `body {
  display: flex;
  justify-content: center;
  align-items: center;
  height: 100vh;
  background-color: #1a1a2e;
  color: #dcdcdc;
  font-family: sans-serif;
  margin: 0;
}
.container {
  text-align: center;
}`,
    js: `console.log('Game script not yet loaded.');`
};
