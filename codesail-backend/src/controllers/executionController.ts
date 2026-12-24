import { Request, Response } from 'express';
import { z } from 'zod';
import { createRequire } from 'node:module';
import { ok, fail } from '../utils/http.js';

const require = createRequire(import.meta.url);

interface CppRunResult {
  status: string;
  output?: string;
  error?: string | null;
  exitCode?: number | null;
  executionTime?: number;
  compileTime?: number;
  phase?: string;
  detail?: string;
}

interface CppRunner {
  runCpp: (
    code: string,
    input?: string,
    options?: Record<string, unknown>
  ) => Promise<CppRunResult>;

  checkDockerReady: (
    dockerBin?: string,
    image?: string
  ) => Promise<unknown>;
}

const cppRunner = require('../../dockerCppRunner.cjs') as CppRunner;

const schema = z.object({
  submissionId: z.string(),
  language: z.string(),
  sourceCode: z.string().min(1),
  input: z.string().optional(),
  testCaseId: z.string().optional(),
});

export async function createExecution(req: Request, res: Response) {
  try {
    const body = schema.parse(req.body);

    const language = body.language.toLowerCase();

    if (!['cpp', 'c++', 'cxx'].includes(language)) {
      return fail(
        res,
        400,
        'Currently, only C++ execution is supported.',
        'UNSUPPORTED_LANGUAGE'
      );
    }

    const result = await cppRunner.runCpp(
      body.sourceCode,
      body.input ?? ''
    );

    const success = result.status === 'success';

    return ok(
      res,
      {
        id: `exec-${Date.now()}`,
        status: result.status,
        stdout: result.output ?? '',
        stderr: result.error ?? '',
        exitCode: result.exitCode ?? null,
        executionTime: result.executionTime ?? 0,
        compileTime: result.compileTime ?? 0,
        phase: result.phase ?? '',
        detail: result.detail ?? '',
      },
      success ? 'Code executed successfully' : 'Code execution finished'
    );
  } catch (error) {
    console.error('Execution error:', error);

    return fail(
      res,
      500,
      error instanceof Error ? error.message : 'Code execution failed',
      'EXECUTION_ERROR'
    );
  }
}

export async function getExecution(req: Request, res: Response) {
  return ok(res, {
    id: req.params.id,
    status: 'completed',
  });
}