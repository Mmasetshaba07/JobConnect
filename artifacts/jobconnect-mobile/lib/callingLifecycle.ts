import { getAccountKey, getCurrentUser, onAccountClosure } from './accountStore';
import { callingError, callingOptions, callingTimeout, closeCallingAccount, connectCalling, disconnectCalling } from './callingApi';

export function registerCallingLifecycle(getToken: () => string, getPending: () => Promise<void> | null = () => null) {
  return onAccountClosure(async (account, action) => {
    await getPending();
    const key = getAccountKey(account);
    if (getAccountKey() !== key) throw new Error('The signed-in account changed. Confirm again from the account you want to close.');
    if (!account.callingEnabled && !getCurrentUser()?.callingEnabled && !getToken()) return;
    let temporary = '';
    try {
      let token = getToken();
      if (!token) temporary = token = (await connectCalling({
        method: account.method, contact: account.contact, password: account.password,
        name: account.name, username: account.username,
      }, { signal: callingTimeout() })).token;
      if (getAccountKey() !== key) throw new Error('The signed-in account changed. Confirm again from the account you want to close.');
      await closeCallingAccount({ action }, callingOptions(token));
    } catch (error) {
      throw new Error(`Your device account has not been closed. ${callingError(error)} Reconnect calling first, then try again.`);
    } finally {
      if (temporary) void disconnectCalling(callingOptions(temporary)).catch(() => {});
    }
  });
}
