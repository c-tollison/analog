import App from './App.vue';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { createPinia } from 'pinia';
import { createApp, watch } from 'vue';
import './assets/style.css';
import { setUnauthorizedHandler } from './lib/auth';
import { setErrorReportUser, startErrorReports } from './lib/posthog';
import { queryClient } from './lib/query';
import { router } from './router';
import { useSessionStore } from './stores/session';

startErrorReports();

setUnauthorizedHandler(() => {
    const current = router.currentRoute.value;
    if (current.name === 'sign-in') {
        return;
    }
    void router.replace({
        name: 'sign-in',
        query: { redirect: current.fullPath },
    });
});

const app = createApp(App);

// Vue catches errors in components. Hand them to the browser so they get
// reported too. In dev, Vue's own message is more useful.
if (import.meta.env.PROD) {
    app.config.errorHandler = (error) => window.reportError(error);
}

app.use(createPinia());
app.use(VueQueryPlugin, { queryClient });
app.use(router);

const sessionStore = useSessionStore();
watch(
    () => sessionStore.session?.user.id,
    (userId) => {
        if (userId) {
            setErrorReportUser(userId);
        }
    }
);

app.mount('#app');
