import AsyncStorage from '@react-native-async-storage/async-storage';
import { closeMemberAccount, getMemberToken, memberApiError, openMemberSession, signOutMember, updateMemberPassword, startMemberSignupVerification, verifyMemberSignup, startMemberPasswordReset, verifyMemberPasswordReset } from './memberApi';

export type AuthMethod = 'email' | 'phone';

export type Account = {
  contact: string;
  method: AuthMethod;
  name: string;
  username: string;
  password: string;
  bio?: string;
  pictureUri?: string;
  deactivated?: boolean;
  firstName?: string;
  lastName?: string;
  identityChangedAt?: Partial<Record<keyof ProfileIdentity, number>>;
  publicId?: string;
  callingEnabled?: boolean;
  phoneNumber?: string;
};

export type ProfileIdentity = { username: string; firstName: string; lastName: string };
export const IDENTITY_CHANGE_WAIT = 3 * 24 * 60 * 60 * 1000;

export function getProfileIdentity(account: Account | null = currentUser): ProfileIdentity {
  const parts = account?.name.trim().split(/\s+/) ?? [];
  return {
    username: account?.username ?? '',
    firstName: account?.firstName ?? parts[0] ?? '',
    lastName: account?.lastName ?? parts.slice(1).join(' '),
  };
}

export function getIdentityNextChange(field: keyof ProfileIdentity, account: Account | null = currentUser) {
  const changedAt = account?.identityChangedAt?.[field];
  return changedAt === undefined ? 0 : changedAt + IDENTITY_CHANGE_WAIT;
}

export function getAccountUsername(ownerId: string | undefined, fallback: string) {
  return accounts.find((account) => getAccountKey(account) === ownerId)?.username ?? fallback;
}

export function getPublicAccount(key: string) {
  const account = accounts.find((candidate) => candidate.publicId === key && !candidate.deactivated);
  if (!account) return undefined;
  return { id: key, ownerId: getAccountKey(account), name: account.name, ...getProfileIdentity(account), bio: account.bio, pictureUri: account.pictureUri };
}

export function getPublicMembers() {
  return accounts.filter(account => !account.deactivated && account.publicId).map(account => getPublicAccount(account.publicId!)!);
}

export function getProfileId(ownerId: string | undefined, fallbackName: string) {
  return accounts.find((account) => getAccountKey(account) === ownerId)?.publicId ?? `sample:${fallbackName}`;
}

type AccountResult =
  | { ok: true; account: Account }
  | { ok: false; message: string };

const ACCOUNTS_KEY = 'jobconnect.accounts';

let accounts: Account[] = [];
let currentUser: Account | null = null;
let welcomePending = false;
let notificationIntroPending = false;
let loadPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();
const beforeClosure = new Set<(account: Account, action: 'delete' | 'deactivate') => Promise<void>>();

export function onAccountClosure(handler: (account: Account, action: 'delete' | 'deactivate') => Promise<void>) {
  beforeClosure.add(handler);
  return () => { beforeClosure.delete(handler); };
}

export async function markCallingEnabled(key: string) {
  const next = accounts.map(account => getAccountKey(account) === key ? { ...account, callingEnabled: true } : account);
  await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(next));
  accounts = next;
  if (getAccountKey() === key) { currentUser = next.find(account => getAccountKey(account) === key) ?? null; notify(); }
}

function canonicalContact(method: AuthMethod, value: string) {
  const trimmed = value.trim();
  return method === 'email'
    ? trimmed.toLowerCase()
    : trimmed.replace(/[\s\-().]/g, '');
}

async function ensureLoaded() {
  if (!loadPromise) {
    loadPromise = AsyncStorage.getItem(ACCOUNTS_KEY)
      .then(async (stored) => {
        if (stored) {
          const parsed = JSON.parse(stored) as Account[];
          accounts = Array.isArray(parsed) ? parsed.map((account) => ({
            ...account, publicId: account.publicId ?? `member-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          })) : [];
          if (Array.isArray(parsed) && parsed.some((account) => !account.publicId)) {
            await persistAccounts().catch((error) => console.error('Could not save profile links:', error));
          }
        }
      })
      .catch(() => {
        accounts = [];
      });
  }

  await loadPromise;
}

async function persistAccounts() {
  await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

function notify() {
  listeners.forEach((listener) => listener());
}

export function getCurrentUser() {
  return currentUser;
}

export function getAccountKey(account = currentUser) {
  return account ? `${account.method}:${account.contact}` : 'guest';
}

export function isAccountActive(key?: string) {
  if (!key) return true;
  return accounts.some((account) => getAccountKey(account) === key && !account.deactivated);
}

export async function updateProfile(bio: string, pictureUri?: string, identity?: ProfileIdentity) {
  if (!currentUser) throw new Error('Log in to edit your profile.');
  const original = getProfileIdentity();
  const nextIdentity = identity ? {
    username: identity.username.trim().replace(/^@+/, ''),
    firstName: identity.firstName.trim(),
    lastName: identity.lastName.trim(),
  } : original;
  if (!nextIdentity.firstName || !nextIdentity.username) throw new Error('Enter your first name and username.');
  if (nextIdentity.username !== original.username && !/^[a-zA-Z0-9_.]{1,30}$/.test(nextIdentity.username)) {
    throw new Error('Use 1–30 letters, numbers, underscores or dots for your username.');
  }
  if (nextIdentity.username !== original.username && accounts.some((account) =>
    getAccountKey(account) !== getAccountKey() && account.username.toLowerCase() === nextIdentity.username.toLowerCase(),
  )) throw new Error('That username is already taken. Choose another one.');
  const now = Date.now();
  const identityChangedAt = { ...currentUser.identityChangedAt };
  for (const field of ['username', 'firstName', 'lastName'] as const) {
    if (nextIdentity[field] === original[field]) continue;
    const nextChange = getIdentityNextChange(field);
    if (now < nextChange) {
      const label = { username: 'username', firstName: 'first name', lastName: 'last name' }[field];
      throw new Error(`You can change your ${label} again on ${new Date(nextChange).toLocaleString()}.`);
    }
    identityChangedAt[field] = now;
  }
  const updated = {
    ...currentUser, ...nextIdentity, identityChangedAt,
    name: [nextIdentity.firstName, nextIdentity.lastName].filter(Boolean).join(' '),
    bio: bio.trim(), pictureUri,
  };
  const next = accounts.map((account) =>
    getAccountKey(account) === getAccountKey(currentUser) ? updated : account,
  );
  await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(next));
  accounts = next;
  currentUser = updated;
  notify();
}

export async function closeCurrentAccount(action: 'delete' | 'deactivate', password: string) {
  if (!currentUser || currentUser.password !== password) {
    return { ok: false, message: 'Enter your correct current password to confirm.' };
  }
  const account = currentUser;
  const key = getAccountKey(account);
  try {
    if (getMemberToken()) {
      await closeMemberAccount(action, password);
    } else {
      for (const handler of beforeClosure) await handler(account, action);
    }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'Could not close your shared calling account. Try again online.' };
  }
  if (getAccountKey() !== key) return { ok: false, message: 'The signed-in account changed. Please confirm again from the account you want to close.' };
  const next = action === 'delete'
    ? accounts.filter((account) => getAccountKey(account) !== key)
    : accounts.map((account) => getAccountKey(account) === key
      ? { ...account, deactivated: true } : account);
  await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(next));
  accounts = next;
  logoutAccount();
  return { ok: true, message: '', key };
}

export function subscribeToAccount(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function registerAccount(input: Omit<Account, 'contact'> & { contact: string }) {
  await ensureLoaded();
  const contact = canonicalContact(input.method, input.contact);
  const alreadyRegistered = accounts.some(
    (account) => account.method === input.method && account.contact === contact,
  );

  if (alreadyRegistered) {
    return {
      ok: false,
      message: `That ${input.method === 'email' ? 'email address' : 'phone number'} is already registered. Log in instead.`,
    } satisfies AccountResult;
  }

  if (accounts.some((account) => account.username.toLowerCase() === input.username.toLowerCase())) {
    return { ok: false, message: 'That username is already taken. Choose another one.' } satisfies AccountResult;
  }

  let session;
  try {
    session = await openMemberSession({
      intent: 'register', method: input.method, contact, password: input.password,
      name: input.name, username: input.username,
    });
  } catch (error) {
    return { ok: false, message: memberApiError(error).message } satisfies AccountResult;
  }
  const account = { ...input, contact, publicId: session.member.id };
  accounts = [...accounts, account];
  currentUser = account;
  welcomePending = true;
  notificationIntroPending = true;
  await persistAccounts();
  notify();
  return { ok: true, account } satisfies AccountResult;
}

export async function beginVerifiedRegistration(input: {
  email: string; phoneNumber?: string; name: string; username: string; password: string;
}) {
  await ensureLoaded();
  try {
    await startMemberSignupVerification(input);
    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, message: memberApiError(error).message };
  }
}

export async function finishVerifiedRegistration(input: {
  email: string; phoneNumber?: string; name: string; username: string; password: string; bio?: string;
}, code: string) {
  const session = await verifyMemberSignup(input.email, code);
  const account: Account = {
    method: 'email', contact: canonicalContact('email', input.email), name: session.member.name,
    username: session.member.username, password: input.password, phoneNumber: input.phoneNumber,
    bio: input.bio?.trim() ?? '', publicId: session.member.id,
  };
  accounts = [...accounts.filter(item => getAccountKey(item) !== getAccountKey(account)), account];
  currentUser = account;
  await persistAccounts();
  notificationIntroPending = true;
  notify();
  return account;
}

export async function beginPasswordReset(email: string) {
  await startMemberPasswordReset(email);
}

export async function finishPasswordReset(email: string, code: string, password: string) {
  await verifyMemberPasswordReset(email, code, password);
  const contact = canonicalContact('email', email);
  const old = accounts.find(item => item.method === 'email' && item.contact === contact);
  if (old) accounts = accounts.map(item => item.method === 'email' && item.contact === contact ? { ...item, password, deactivated: false } : item);
  currentUser = null;
  await persistAccounts();
  notify();
}

export async function loginAccount(
  method: AuthMethod,
  rawContact: string,
  password: string,
): Promise<AccountResult> {
  await ensureLoaded();
  const contact = canonicalContact(method, rawContact);
  const account = accounts.find(
    (candidate) => candidate.method === method && candidate.contact === contact,
  );

  let session;
  try {
    session = await openMemberSession({ intent: 'login', method, contact, password });
  } catch (error) {
    const apiError = memberApiError(error);
    if (apiError.status !== 404 || !account || account.password !== password) {
      return { ok: false, message: apiError.status === 404 && account
        ? 'That password is not correct.'
        : apiError.message };
    }
    try {
      session = await openMemberSession({
        intent: 'register', method, contact, password,
        name: account.name, username: account.username,
      });
    } catch (migrationError) {
      return { ok: false, message: memberApiError(migrationError).message };
    }
  }
  const signedIn: Account = {
    ...(account ?? { method, contact, bio: '' }),
    name: session.member.name, username: session.member.username,
    password, publicId: session.member.id, deactivated: false,
  };
  const existingIndex = accounts.findIndex((candidate) =>
    candidate.method === method && candidate.contact === contact,
  );
  accounts = existingIndex < 0
    ? [...accounts, signedIn]
    : accounts.map((candidate, index) => index === existingIndex ? signedIn : candidate);
  currentUser = signedIn;
  await persistAccounts();
  notificationIntroPending = true;
  notify();
  return { ok: true, account: signedIn };
}

export async function resetAccountPassword(
  method: AuthMethod,
  rawContact: string,
  password: string,
) {
  await ensureLoaded();
  const contact = canonicalContact(method, rawContact);
  const index = accounts.findIndex(
    (account) => account.method === method && account.contact === contact,
  );

  if (index === -1) {
    return false;
  }

  const updatedAccount = { ...accounts[index], password };
  accounts = accounts.map((account, accountIndex) =>
    accountIndex === index ? updatedAccount : account,
  );
  if (currentUser?.contact === contact && currentUser.method === method) {
    currentUser = updatedAccount;
  }
  await persistAccounts();
  notify();
  return true;
}

export async function updateCurrentPassword(currentPassword: string, password: string) {
  if (!currentUser) {
    return false;
  }

  await updateMemberPassword(currentPassword, password);
  return resetAccountPassword(currentUser.method, currentUser.contact, password);
}

export function logoutAccount() {
  void signOutMember();
  currentUser = null;
  welcomePending = false;
  notificationIntroPending = false;
  notify();
}

export function consumeWelcomeMessage() {
  if (!welcomePending) {
    return false;
  }

  welcomePending = false;
  return true;
}

export function consumeNotificationIntro() {
  if (!notificationIntroPending) {
    return false;
  }

  notificationIntroPending = false;
  return true;
}