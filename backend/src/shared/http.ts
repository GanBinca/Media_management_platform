import type { Response } from 'express';

export interface ApiResponse<TData extends Record<string, unknown> = Record<string, never>> {
  readonly ok: boolean;
  readonly message: string;
  readonly data?: TData;
}

export function sendModuleStatus(response: Response, moduleName: string): void {
  response.status(200).json({
    ok: true,
    message: `${moduleName} module is ready`,
    data: {
      module: moduleName,
      mode: 'scaffold'
    }
  } satisfies ApiResponse<{ module: string; mode: string }>);
}

export function sendNotImplemented(response: Response, moduleName: string, action: string): void {
  response.status(501).json({
    ok: false,
    message: `${moduleName}.${action} is not implemented yet`,
    data: {
      module: moduleName,
      action
    }
  } satisfies ApiResponse<{ module: string; action: string }>);
}
