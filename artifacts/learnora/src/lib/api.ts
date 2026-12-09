import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

/** Small fetch helper for the endpoints that were added after the generated client. */
export async function apiFetch<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    credentials: 'include',
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  let data: any = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    const error: any = new Error(data?.error || 'Something went wrong. Please try again.');
    error.status = res.status;
    throw error;
  }
  return data as T;
}

export type Summary = { hasProfile: boolean; unreadMessages: number; unreadNotifications: number; pendingClassRequests: number };
export type ChatMessage = { id: string; fromMe: boolean; partnerProfileId: string; partnerName: string; partnerRole: string; body: string; read: boolean; createdAt: string };
export type Notice = { id: string; title: string; body: string; kind: string; targetUrl?: string; read: boolean; createdAt: string };
export type ClassItem = { id: string; tutorId: string; tutorProfileId: string; tutorName: string; studentProfileId: string; studentName: string; subject: string; preferredTime: string; note: string; durationMinutes: number; isDemo: boolean; status: string; attended: boolean | null; attendanceDate?: string; attendanceStartTime?: string; attendanceEndTime?: string; attendanceConfirmed?: boolean; createdAt: string };
export type IssueItem = { id: string; subject: string; details: string; status: string; adminNote: string; createdAt: string };

export const keys = {
  summary: ['summary'], messages: ['messages'], notifications: ['notifications'],
  classes: ['classes'], issues: ['issues'], adminMe: ['admin-me'], adminData: ['admin-data'],
};

export function useSummary(enabled = true) {
  return useQuery<Summary>({ queryKey: keys.summary, queryFn: () => apiFetch('/me/summary'), enabled, refetchInterval: 30000, retry: false });
}
export function useIsAdmin(enabled = true) {
  const q = useQuery<{ isAdmin: boolean }>({ queryKey: keys.adminMe, queryFn: () => apiFetch('/admin/me'), enabled, retry: false, staleTime: 5 * 60 * 1000 });
  return Boolean(q.data?.isAdmin);
}
export const useMessages = () => useQuery<ChatMessage[]>({ queryKey: keys.messages, queryFn: () => apiFetch('/messages'), refetchInterval: 5000, retry: false });
export const useNotifications = () => useQuery<Notice[]>({ queryKey: keys.notifications, queryFn: () => apiFetch('/notifications'), refetchInterval: 15000, retry: false });
export const useClasses = () => useQuery<ClassItem[]>({ queryKey: keys.classes, queryFn: () => apiFetch('/classes'), retry: false });
export const useIssues = () => useQuery<IssueItem[]>({ queryKey: keys.issues, queryFn: () => apiFetch('/issues'), retry: false });

/** A mutation that refreshes the listed query keys when it succeeds. */
export function useAction<TVars = any>(fn: (vars: TVars) => Promise<any>, refresh: (readonly string[])[] = []) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => { refresh.forEach((queryKey) => client.invalidateQueries({ queryKey: queryKey as string[] })); },
  });
}
