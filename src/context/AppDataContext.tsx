import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type {
  Account,
  AccountGroup,
  AccountGroupInput,
  AccountInput,
  AppData,
  Content,
  ContentInput,
  ContentStatus,
  HotTopic,
  Material,
  MaterialInput,
  PublishJob,
  PublishJobInput,
  Task,
  Topic,
  TopicInput
} from '../types';
import {
  addAccountGroupToData,
  addAccountsToData,
  addAccountsToGroupInData,
  addAccountToData,
  deleteAccountFromData,
  deleteAccountGroupFromData,
  deleteAccountsFromData,
  updateAccountGroupInData,
  updateAccountInData
} from '../services/accountService';
import { appDataService } from '../services/appDataService';
import { upsertMetricInData, upsertReviewInData, type MetricPatch, type ReviewPatch } from '../services/analyticsService';
import {
  addContentToData,
  addTaskToData,
  cancelPublishJobInData,
  createPublishJobInData,
  deleteContentFromData,
  deleteTaskFromData,
  executePublishJobInData,
  importContentsToData,
  markPublishJobManuallyPublishedInData,
  markPublishJobReadyForReviewInData,
  retryPublishJobFailuresInData,
  updateContentInData,
  updateContentStatusInData,
  updateTaskInData
} from '../services/contentService';
import { addMaterialToData, deleteMaterialFromData, updateMaterialInData } from '../services/materialService';
import { addTopicToData, deleteTopicFromData, updateHotTopicInData, updateTopicInData } from '../services/topicService';
import { useAuth } from './AuthContext';

interface AppDataContextValue {
  data: AppData;
  addTopic: (input: TopicInput) => Topic;
  updateTopic: (id: string, patch: Partial<TopicInput>) => void;
  deleteTopic: (id: string) => void;
  addContent: (input: ContentInput) => Content;
  updateContent: (id: string, patch: Partial<ContentInput>) => void;
  deleteContent: (id: string) => void;
  updateContentStatus: (id: string, status: ContentStatus) => void;
  addTask: (input: Omit<Task, 'id' | 'createdAt' | 'updatedAt'>) => Task;
  updateTask: (id: string, patch: Partial<Omit<Task, 'id' | 'createdAt' | 'updatedAt'>>) => void;
  deleteTask: (id: string) => void;
  upsertMetric: (contentId: string, patch: MetricPatch) => void;
  upsertReview: (contentId: string, patch: ReviewPatch) => void;
  addAccount: (input: AccountInput) => Account;
  addAccounts: (inputs: AccountInput[]) => void;
  updateAccount: (id: string, patch: Partial<AccountInput>) => void;
  deleteAccount: (id: string) => void;
  deleteAccounts: (ids: string[]) => void;
  addAccountGroup: (input: AccountGroupInput) => AccountGroup;
  updateAccountGroup: (id: string, patch: Partial<AccountGroupInput>) => void;
  deleteAccountGroup: (id: string) => void;
  addAccountsToGroup: (accountIds: string[], groupId: string) => void;
  addMaterial: (input: MaterialInput) => Material;
  updateMaterial: (id: string, patch: Partial<MaterialInput>) => void;
  deleteMaterial: (id: string) => void;
  updateHotTopic: (id: string, patch: Partial<HotTopic>) => void;
  createPublishJob: (input: PublishJobInput) => PublishJob;
  executePublishJob: (id: string) => void;
  retryPublishJobFailures: (id: string) => void;
  cancelPublishJob: (id: string) => void;
  markPublishJobManuallyPublished: (id: string) => void;
  markPublishJobReadyForReview: (id: string, publishUrl: string) => void;
  importContents: (contents: ContentInput[]) => void;
  replaceData: (data: AppData) => void;
  clearCurrentUserData: () => void;
  resetDemoData: () => void;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

export function AppDataProvider({ children }: { children: ReactNode }) {
  const user = useAuthenticatedUser();
  const [data, setData] = useState<AppData>(() => appDataService.load(user.id));

  useEffect(() => {
    appDataService.save(user.id, data);
  }, [data, user.id]);

  const value = useMemo<AppDataContextValue>(() => {
    const updateData = (recipe: (draft: AppData) => AppData) => {
      setData((current) => recipe(current));
    };

    return {
      data,
      addTopic(input) {
        const result = addTopicToData(data, input);
        setData(result.data);
        return result.topic;
      },
      updateTopic(id, patch) {
        updateData((current) => updateTopicInData(current, id, patch));
      },
      deleteTopic(id) {
        updateData((current) => deleteTopicFromData(current, id));
      },
      addContent(input) {
        const result = addContentToData(data, input);
        setData(result.data);
        return result.content;
      },
      updateContent(id, patch) {
        updateData((current) => updateContentInData(current, id, patch));
      },
      deleteContent(id) {
        updateData((current) => deleteContentFromData(current, id));
      },
      updateContentStatus(id, status) {
        updateData((current) => updateContentStatusInData(current, id, status));
      },
      addTask(input) {
        const result = addTaskToData(data, input);
        setData(result.data);
        return result.task;
      },
      updateTask(id, patch) {
        updateData((current) => updateTaskInData(current, id, patch));
      },
      deleteTask(id) {
        updateData((current) => deleteTaskFromData(current, id));
      },
      upsertMetric(contentId, patch) {
        updateData((current) => upsertMetricInData(current, contentId, patch));
      },
      upsertReview(contentId, patch) {
        updateData((current) => upsertReviewInData(current, contentId, patch));
      },
      addAccount(input) {
        const result = addAccountToData(data, input);
        setData(result.data);
        return result.account;
      },
      addAccounts(inputs) {
        updateData((current) => addAccountsToData(current, inputs));
      },
      updateAccount(id, patch) {
        updateData((current) => updateAccountInData(current, id, patch));
      },
      deleteAccount(id) {
        updateData((current) => deleteAccountFromData(current, id));
      },
      deleteAccounts(ids) {
        updateData((current) => deleteAccountsFromData(current, ids));
      },
      addAccountGroup(input) {
        const result = addAccountGroupToData(data, input);
        setData(result.data);
        return result.group;
      },
      updateAccountGroup(id, patch) {
        updateData((current) => updateAccountGroupInData(current, id, patch));
      },
      deleteAccountGroup(id) {
        updateData((current) => deleteAccountGroupFromData(current, id));
      },
      addAccountsToGroup(accountIds, groupId) {
        updateData((current) => addAccountsToGroupInData(current, accountIds, groupId));
      },
      addMaterial(input) {
        const result = addMaterialToData(data, input);
        setData(result.data);
        return result.material;
      },
      updateMaterial(id, patch) {
        updateData((current) => updateMaterialInData(current, id, patch));
      },
      deleteMaterial(id) {
        updateData((current) => deleteMaterialFromData(current, id));
      },
      updateHotTopic(id, patch) {
        updateData((current) => updateHotTopicInData(current, id, patch));
      },
      createPublishJob(input) {
        const result = createPublishJobInData(data, input);
        setData(result.data);
        return result.publishJob;
      },
      executePublishJob(id) {
        updateData((current) => executePublishJobInData(current, id));
      },
      retryPublishJobFailures(id) {
        updateData((current) => retryPublishJobFailuresInData(current, id));
      },
      cancelPublishJob(id) {
        updateData((current) => cancelPublishJobInData(current, id));
      },
      markPublishJobManuallyPublished(id) {
        updateData((current) => markPublishJobManuallyPublishedInData(current, id));
      },
      markPublishJobReadyForReview(id, publishUrl) {
        updateData((current) => markPublishJobReadyForReviewInData(current, id, publishUrl));
      },
      importContents(contents) {
        updateData((current) => importContentsToData(current, contents));
      },
      replaceData(nextData) {
        setData(nextData);
      },
      clearCurrentUserData() {
        setData(createEmptyAppData());
      },
      resetDemoData() {
        setData(appDataService.resetDemoData(user.id));
      }
    };
  }, [data, user.id]);

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

function useAuthenticatedUser() {
  const { user } = useAuth();
  if (!user) {
    throw new Error('AppDataProvider requires an authenticated user');
  }
  return user;
}

export function useAppData() {
  const context = useContext(AppDataContext);
  if (!context) {
    throw new Error('useAppData must be used within AppDataProvider');
  }
  return context;
}

function createEmptyAppData(): AppData {
  return {
    platforms: [],
    accounts: [],
    accountGroups: [],
    topics: [],
    contents: [],
    tasks: [],
    materials: [],
    metrics: [],
    reviews: [],
    publishJobs: [],
    audienceInsights: [],
    hotTopics: []
  };
}

