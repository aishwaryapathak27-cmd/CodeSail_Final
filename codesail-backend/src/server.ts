
import express from 'express';
import cors from 'cors';
import { createServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import jwt from 'jsonwebtoken';
import { createRequire } from 'node:module';

import { env } from './config/env.js';
import { prisma } from './config/db.js';
import routes from './routes/index.js';

const app = express();

app.use(cors({
  origin: env.CLIENT_ORIGIN,
  credentials: true
}));

app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    data: {
      service: 'codesail-api',
      status: 'healthy'
    }
  });
});

app.use('/api', routes);

app.use((
  err: unknown,
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) => {
  console.error(err);

  res.status(500).json({
    success: false,
    message: 'Internal server error',
    error: {
      code: 'INTERNAL_ERROR',
      details: {}
    }
  });
});

const server = createServer(app);

const wss = new WebSocketServer({
  server,
  path: '/ws/execute'
});

interface InteractiveRunner {
  write(input: string): void;
  stop(): void;
  close(): void;
}
interface InteractiveRunnerModule {
  startInteractiveCpp(
    code: string,
    callbacks: {
      onMessage: (message: Record<string, unknown>) => void;
    }
  ): Promise<InteractiveRunner>;
}

const require = createRequire(import.meta.url);

const interactiveRunner = require(
  '../interactiveCppRunner.cjs'
) as InteractiveRunnerModule;

wss.on('connection', (ws: WebSocket) => {
  let authenticated = false;
  let runner: InteractiveRunner | null = null;
  let sessionStarted = false;

  const authTimeout = setTimeout(() => {
    if (!authenticated) {
      ws.close(4001, 'Authentication timeout');
    }
  }, 10000);

  const send = (message: Record<string, unknown>) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  };

  ws.on('message', async (raw) => {
    try {
      const message = JSON.parse(raw.toString());

      if (!authenticated) {
        if (
          message.type !== 'start' ||
          typeof message.token !== 'string' ||
          typeof message.sourceCode !== 'string'
        ) {
          ws.close(4001, 'Invalid authentication message');
          return;
        }

        try {
          jwt.verify(message.token, env.JWT_SECRET);
        } catch {
          ws.close(4001, 'Invalid or expired token');
          return;
        }

        authenticated = true;
        clearTimeout(authTimeout);

        if (sessionStarted) return;
        sessionStarted = true;

        const language = String(message.language || 'cpp').toLowerCase();

        if (!['cpp', 'c++', 'cxx'].includes(language)) {
          send({
            type: 'error',
            message: 'Only C++ execution is currently supported.'
          });
          ws.close();
          return;
        }

        send({ type: 'status', message: 'Starting execution...' });

        runner = await interactiveRunner.startInteractiveCpp(
          message.sourceCode,
          {
            onMessage: (event) => send(event)
          }
        );

        return;
      }

      if (message.type === 'input') {
        if (typeof message.data !== 'string') return;

        if (Buffer.byteLength(message.data, 'utf8') > 4096) {
          send({
            type: 'error',
            message: 'Input message is too large.'
          });
          return;
        }

        runner?.write(message.data);
      }

           if (message.type === 'stop') {
        if (runner) {
          runner.stop();
        } else {
          send({
            type: 'terminated',
            message: 'Execution stopped.'
          });
        }

        ws.close();
        return;
      }

      if (message.type === 'close') {
        runner?.close();
        ws.close();
        return;
      }
    } catch (error) {
      console.error('Interactive execution error:', error);

      send({
        type: 'error',
        message: error instanceof Error
          ? error.message
          : 'Execution failed.'
      });
    }
  });

  ws.on('close', () => {
    clearTimeout(authTimeout);
    runner?.stop();
  });
  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
    runner?.close();
  });
});

server.listen(env.PORT, () => {
  console.log(`CodeSail API listening on http://localhost:${env.PORT}`);
  console.log(`Interactive execution WebSocket: ws://localhost:${env.PORT}/ws/execute`);
});

process.on('SIGINT', async () => {
  wss.close();
  server.close();
  await prisma.$disconnect();
  process.exit(0);
});

