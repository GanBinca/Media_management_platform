import { Router } from 'express';
import { sendModuleStatus, sendNotImplemented } from '../../shared/http.js';

export function createAuthRouter(): Router {
  const router = Router();

  router.get('/status', (_request, response) => {
    sendModuleStatus(response, 'auth');
  });

  router.post('/register', (_request, response) => {
    sendNotImplemented(response, 'auth', 'register');
  });

  router.post('/login', (_request, response) => {
    sendNotImplemented(response, 'auth', 'login');
  });

  router.post('/refresh', (_request, response) => {
    sendNotImplemented(response, 'auth', 'refresh');
  });

  router.post('/logout', (_request, response) => {
    sendNotImplemented(response, 'auth', 'logout');
  });

  router.get('/me', (_request, response) => {
    sendNotImplemented(response, 'auth', 'me');
  });

  return router;
}
