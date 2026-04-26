export async function getGoogleAccessToken(interactive: boolean): Promise<string | null> {
  const result = await chrome.identity.getAuthToken({ interactive });
  return result.token ?? null;
}

export async function clearGoogleAccessToken(token: string): Promise<void> {
  await chrome.identity.removeCachedAuthToken({ token });
}
