import { useCallback, useState } from "react";

/**
 * Pull-to-refresh state that only spins for a pull the customer started. Binding a
 * RefreshControl to a query's isRefetching also spins it for background refetches (a save
 * elsewhere invalidating the list), and iOS can leave that spinner stuck at the top.
 */
export function usePullRefresh(refetch: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  }, [refetch]);
  return { refreshing, onRefresh };
}
