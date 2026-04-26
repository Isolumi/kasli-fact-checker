export interface AuthenticatedUser {
  id: string;
  email?: string;
}

export type AuthVerifier = (accessToken: string) => Promise<AuthenticatedUser>;

export function readBearerToken(header: string | undefined): string | null {
  if (!header?.startsWith("Bearer ")) {
    return null;
  }

  const token = header.slice("Bearer ".length).trim();
  return token.length > 0 ? token : null;
}

export async function verifyGoogleAccessToken(accessToken: string): Promise<AuthenticatedUser> {
  const response = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  if (!response.ok) {
    throw new Error("Google token verification failed.");
  }

  const body = (await response.json()) as { sub?: string; email?: string };

  if (!body.sub) {
    throw new Error("Google userinfo response did not include sub.");
  }

  return {
    id: body.sub,
    ...(body.email ? { email: body.email } : {})
  };
}
