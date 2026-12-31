import { ApiError } from './api';
import { MutationCache, QueryCache, QueryClient } from '@tanstack/vue-query';

const MAX_RETRIES = 2;
const THIRTY_MINUTES = 30 * 60_000;

// The page shows a failed load as a message, so without this a bug in one
// would never be reported.
function onError(error: Error) {
    if (!(error instanceof ApiError)) {
        window.reportError(error);
    }
}

export const queryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
        queries: {
            staleTime: 30_000,
            // Keeps pages in memory long enough that going back skips the spinner.
            gcTime: THIRTY_MINUTES,
            refetchOnWindowFocus: false,
            retry: (failureCount, error) =>
                failureCount < MAX_RETRIES &&
                !(
                    error instanceof ApiError &&
                    error.status >= 400 &&
                    error.status < 500
                ),
        },
    },
});
