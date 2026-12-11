import { supabase } from "@/lib/supabase";

export async function getAuthHeaders(
  expectedUserId: string
): Promise<Record<string, string>> {
  const { data, error } = await supabase.auth.getSession();

  if (error || !data.session?.access_token) {
    throw new Error("Your session has expired. Please sign in again.");
  }

  if (data.session.user.id !== expectedUserId) {
    throw new Error("Your session has changed. Please sign in again.");
  }

  return {
    Authorization: `Bearer ${data.session.access_token}`,
  };
}

export async function getApiError(
  response: Response,
  fallback: string
): Promise<string> {
  if (response.status === 401) {
    return "Your session has expired. Please sign in again.";
  }

  if (response.status === 403) {
    return "You are not authorized to perform this action.";
  }

  try {
    const data = await response.json();

    if (typeof data.detail === "string") {
      return data.detail;
    }
  } catch {
    // The server did not return a JSON response.
  }

  return `${fallback} (HTTP ${response.status})`;
}
