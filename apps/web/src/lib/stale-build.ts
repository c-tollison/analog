import { type Router, START_LOCATION } from 'vue-router';

/**
 * A deploy replaces every page file, so a tab opened before it can ask for one
 * that's gone. Load the page in full instead, which gets the new version. Skips
 * the first page of a load, so a file that's really missing can't loop.
 */
export function reloadOnMissingFiles(router: Router) {
    const importErrors = new WeakSet<Error>();

    window.addEventListener('vite:preloadError', (event) => {
        importErrors.add(event.payload);
    });

    router.onError((error, to, from) => {
        if (importErrors.has(error) && from !== START_LOCATION) {
            window.location.assign(to.fullPath);
        } else {
            window.reportError(error);
        }
    });
}
