<script setup lang="ts">
import FormError from '@/components/FormError.vue';
import { Button } from '@/components/shadcn-components/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@/components/shadcn-components/card';
import { Spinner } from '@/components/shadcn-components/spinner';
import { useUpdatePreferences } from '@/composables/useUsers';
import { useSessionStore } from '@/stores/session';

import { storeToRefs } from 'pinia';
import { computed } from 'vue';

const { session } = storeToRefs(useSessionStore());
const preferences = useUpdatePreferences();

const isUnanswered = computed(
    () => !!session.value && session.value.user.allowRecordings == null
);

function answer(allowRecordings: boolean) {
    preferences.mutate({ allowRecordings });
}
</script>

<template>
    <Card
        v-if="isUnanswered"
        role="region"
        aria-labelledby="recording-prompt-title"
        class="motion-safe:animate-in fade-in slide-in-from-bottom-2 animation-duration-300 fixed inset-x-4 bottom-24 z-40 shadow-lg md:left-auto md:bottom-4 md:w-96"
    >
        <CardHeader>
            <CardTitle id="recording-prompt-title">
                Can we record your screen while you use Analog?
            </CardTitle>
            <CardDescription>
                It shows us what's broken or confusing. We only see Analog, and
                what you type is hidden. You can change your answer in Edit
                profile.
                <RouterLink class="underline" :to="{ name: 'privacy' }">
                    Privacy
                </RouterLink>
            </CardDescription>
        </CardHeader>
        <CardContent v-if="preferences.error.value">
            <FormError :message="preferences.error.value.message" />
        </CardContent>
        <CardFooter class="gap-2">
            <Button
                variant="outline"
                class="flex-1"
                :disabled="preferences.isPending.value"
                @click="answer(false)"
            >
                <Spinner
                    v-if="
                        preferences.isPending.value &&
                        preferences.variables.value?.allowRecordings === false
                    "
                />
                No
            </Button>
            <Button
                variant="outline"
                class="flex-1"
                :disabled="preferences.isPending.value"
                @click="answer(true)"
            >
                <Spinner
                    v-if="
                        preferences.isPending.value &&
                        preferences.variables.value?.allowRecordings
                    "
                />
                Yes
            </Button>
        </CardFooter>
    </Card>
</template>
