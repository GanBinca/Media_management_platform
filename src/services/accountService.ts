import type { Account, AccountGroup, AccountGroupInput, AccountInput, AppData } from '../types';
import { makeId } from '../utils/format';
import { emptyAuthState } from './accountAuthService';

export interface AccountMutationResult {
  data: AppData;
  account: Account;
}

export interface AccountGroupMutationResult {
  data: AppData;
  group: AccountGroup;
}

export function addAccountToData(data: AppData, input: AccountInput): AccountMutationResult {
  const now = new Date().toISOString();
  const account: Account = {
    ...input,
    credential: input.credential ?? null,
    auth: input.auth ?? emptyAuthState(input.credential ? 'credential_saved' : 'not_configured'),
    id: makeId('account'),
    createdAt: now,
    updatedAt: now
  };

  return {
    account,
    data: {
      ...data,
      accounts: [account, ...data.accounts],
      accountGroups: syncGroupsForAccounts(data.accountGroups, [account], now)
    }
  };
}

export function addAccountsToData(data: AppData, inputs: AccountInput[]) {
  const now = new Date().toISOString();
  const accounts = inputs.map<Account>((input) => ({
    ...input,
    credential: input.credential ?? null,
    auth: input.auth ?? emptyAuthState(input.credential ? 'credential_saved' : 'not_configured'),
    id: makeId('account'),
    createdAt: now,
    updatedAt: now
  }));

  return {
    ...data,
    accounts: [...accounts, ...data.accounts],
    accountGroups: syncGroupsForAccounts(data.accountGroups, accounts, now)
  };
}

export function updateAccountInData(data: AppData, id: string, patch: Partial<AccountInput>) {
  const now = new Date().toISOString();
  return {
    ...data,
    accounts: data.accounts.map((account) => (account.id === id ? { ...account, ...patch, updatedAt: now } : account)),
    accountGroups:
      patch.groupIds === undefined
        ? data.accountGroups
        : data.accountGroups.map((group) => ({
            ...group,
            accountIds: patch.groupIds?.includes(group.id)
              ? uniqueStrings([...group.accountIds, id])
              : group.accountIds.filter((accountId) => accountId !== id),
            updatedAt: now
          }))
  };
}

export function deleteAccountFromData(data: AppData, id: string) {
  const now = new Date().toISOString();
  return {
    ...data,
    accounts: data.accounts.filter((account) => account.id !== id),
    accountGroups: data.accountGroups.map((group) => ({
      ...group,
      accountIds: group.accountIds.filter((accountId) => accountId !== id),
      updatedAt: now
    })),
    topics: data.topics.map((topic) => ({
      ...topic,
      accountIds: topic.accountIds.filter((accountId) => accountId !== id)
    })),
    contents: data.contents.map((content) => ({
      ...content,
      accountIds: content.accountIds.filter((accountId) => accountId !== id)
    }))
  };
}

export function deleteAccountsFromData(data: AppData, ids: string[]) {
  const idSet = new Set(ids);
  const now = new Date().toISOString();
  return {
    ...data,
    accounts: data.accounts.filter((account) => !idSet.has(account.id)),
    accountGroups: data.accountGroups.map((group) => ({
      ...group,
      accountIds: group.accountIds.filter((accountId) => !idSet.has(accountId)),
      updatedAt: now
    })),
    topics: data.topics.map((topic) => ({
      ...topic,
      accountIds: topic.accountIds.filter((accountId) => !idSet.has(accountId))
    })),
    contents: data.contents.map((content) => ({
      ...content,
      accountIds: content.accountIds.filter((accountId) => !idSet.has(accountId))
    }))
  };
}

export function addAccountGroupToData(data: AppData, input: AccountGroupInput): AccountGroupMutationResult {
  const now = new Date().toISOString();
  const group: AccountGroup = {
    ...input,
    accountIds: uniqueStrings(input.accountIds),
    id: makeId('account-group'),
    createdAt: now,
    updatedAt: now
  };

  return {
    group,
    data: {
      ...data,
      accountGroups: [group, ...data.accountGroups],
      accounts: data.accounts.map((account) =>
        group.accountIds.includes(account.id)
          ? { ...account, groupIds: uniqueStrings([...account.groupIds, group.id]), updatedAt: now }
          : account
      )
    }
  };
}

export function updateAccountGroupInData(data: AppData, id: string, patch: Partial<AccountGroupInput>) {
  const now = new Date().toISOString();
  const targetAccountIds = patch.accountIds ? uniqueStrings(patch.accountIds) : undefined;

  return {
    ...data,
    accountGroups: data.accountGroups.map((group) =>
      group.id === id ? { ...group, ...patch, accountIds: targetAccountIds ?? group.accountIds, updatedAt: now } : group
    ),
    accounts:
      targetAccountIds === undefined
        ? data.accounts
        : data.accounts.map((account) => ({
            ...account,
            groupIds: targetAccountIds.includes(account.id)
              ? uniqueStrings([...account.groupIds, id])
              : account.groupIds.filter((groupId) => groupId !== id),
            updatedAt: now
          }))
  };
}

export function deleteAccountGroupFromData(data: AppData, id: string) {
  const now = new Date().toISOString();
  return {
    ...data,
    accountGroups: data.accountGroups.filter((group) => group.id !== id),
    accounts: data.accounts.map((account) =>
      account.groupIds.includes(id)
        ? { ...account, groupIds: account.groupIds.filter((groupId) => groupId !== id), updatedAt: now }
        : account
    )
  };
}

export function addAccountsToGroupInData(data: AppData, accountIds: string[], groupId: string) {
  const now = new Date().toISOString();
  const idSet = new Set(accountIds);
  return {
    ...data,
    accountGroups: data.accountGroups.map((group) =>
      group.id === groupId ? { ...group, accountIds: uniqueStrings([...group.accountIds, ...accountIds]), updatedAt: now } : group
    ),
    accounts: data.accounts.map((account) =>
      idSet.has(account.id) ? { ...account, groupIds: uniqueStrings([...account.groupIds, groupId]), updatedAt: now } : account
    )
  };
}

function syncGroupsForAccounts(groups: AccountGroup[], accounts: Account[], updatedAt: string) {
  return groups.map((group) => {
    const linkedAccountIds = accounts.filter((account) => account.groupIds.includes(group.id)).map((account) => account.id);
    return linkedAccountIds.length
      ? { ...group, accountIds: uniqueStrings([...group.accountIds, ...linkedAccountIds]), updatedAt }
      : group;
  });
}

function uniqueStrings(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)));
}

