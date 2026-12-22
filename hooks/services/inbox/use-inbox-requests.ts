import useSWR from "swr";
import { getRequest, getRequests, getRequestSettings, RequestListParams } from "@/lib/services/inbox-requests";

export function useRequests(p: RequestListParams, active = true) {
  const key = active ? ["/inbox-requests", p.view, p.carrier, p.subsidiaryId ?? "", p.from ?? "", p.to ?? ""] : null;
  const { data, isLoading, error, mutate } = useSWR(key, () => getRequests(p), { refreshInterval: 60_000, keepPreviousData: true });
  return { data, isLoading, isError: !!error, mutate };
}

export function useRequest(id: string | null) {
  const { data, isLoading, error, mutate } = useSWR(id ? ["/inbox-requests/one", id] : null, () => getRequest(id as string), { refreshInterval: 60_000 });
  return { data, isLoading, isError: !!error, mutate };
}

export function useRequestSettings() {
  const { data, isLoading, error, mutate } = useSWR("/inbox-requests/settings", getRequestSettings);
  return { data, isLoading, isError: !!error, mutate };
}
