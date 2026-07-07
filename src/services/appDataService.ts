import type { AppData } from '../types';
import { loadAppData, resetAppData, saveAppData } from '../data/storage';
import { apiClient, isMockApiMode } from './apiClient';

export interface AppDataService {
  load(userId: string): AppData;
  save(userId: string, data: AppData): void;
  resetDemoData(userId: string): AppData;
}

class MockAppDataService implements AppDataService {
  load(userId: string) {
    return loadAppData(userId);
  }

  save(userId: string, data: AppData) {
    saveAppData(userId, data);
  }

  resetDemoData(userId: string) {
    return resetAppData(userId);
  }
}

class ApiBackedAppDataService implements AppDataService {
  load(userId: string): AppData {
    throw createPendingApiError('load', userId);
  }

  save(userId: string, _data: AppData): void {
    throw createPendingApiError('save', userId);
  }

  resetDemoData(userId: string): AppData {
    throw createPendingApiError('resetDemoData', userId);
  }

  get client() {
    return apiClient;
  }
}

export const appDataService: AppDataService = isMockApiMode() ? new MockAppDataService() : new ApiBackedAppDataService();

function createPendingApiError(action: string, userId: string) {
  return new Error(
    `Real API data source is not connected yet. Action: ${action}. User: ${userId}. Keep VITE_USE_MOCK=true until backend endpoints are implemented.`
  );
}

