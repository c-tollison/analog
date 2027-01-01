<script setup lang="ts">
import { ADMIN_ACCESS_HOURS, hasAdminAccess } from '@analog/types';
import BackButton from '@/components/BackButton.vue';
import ConfirmDialog from '@/components/ConfirmDialog.vue';
import FormError from '@/components/FormError.vue';
import { Button } from '@/components/shadcn-components/button';
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/shadcn-components/empty';
import {
    Item,
    ItemActions,
    ItemContent,
    ItemGroup,
    ItemMedia,
    ItemTitle,
} from '@/components/shadcn-components/item';
import { Spinner } from '@/components/shadcn-components/spinner';
import {
    useAddPasskey,
    useConfirmPasskey,
    usePasskeys,
    useRemovePasskey,
} from '@/composables/usePasskeys';
import { formatDate } from '@/lib/dates';
import { staggerIn } from '@/lib/motion';
import { getRedirect } from '@/lib/redirect';
import { useSessionStore } from '@/stores/session';

import { KeyRoundIcon, PlusIcon, Trash2Icon } from '@lucide/vue';
import { useIntervalFn, useNow } from '@vueuse/core';
import { storeToRefs } from 'pinia';
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

const route = useRoute();
const router = useRouter();
const sessionStore = useSessionStore();
const { session } = storeToRefs(sessionStore);
// Access may have ended on another device.
onMounted(() => sessionStore.refresh());

const { data: passkeys, error: loadError } = usePasskeys();
const add = useAddPasskey();
const confirm = useConfirmPasskey();
const remove = useRemovePasskey();

const removingId = ref<string | null>(null);

// Checked again as time passes, so it closes while the page is open.
const now = useNow({ scheduler: (tick) => useIntervalFn(tick, 30_000) });
const isOpen = computed(() =>
    hasAdminAccess(session.value?.session, now.value.getTime())
);
const error = computed(
    () =>
        [loadError, add.error, confirm.error, remove.error].find((e) => e.value)
            ?.value?.message ?? null
);

function addPasskey() {
    confirm.reset();
    add.mutate();
}

async function onConfirm() {
    add.reset();
    try {
        await confirm.mutateAsync();
    } catch {
        // Shown above the button.
        return;
    }
    if (route.query.redirect) {
        await router.replace(getRedirect(route.query));
    }
}

function onRemove() {
    if (removingId.value) {
        remove.mutate(
            { id: removingId.value },
            { onSettled: () => (removingId.value = null) }
        );
    }
}
</script>

<template>
    <div class="mx-auto flex w-full max-w-lg flex-col gap-4">
        <div v-if="isOpen">
            <BackButton
                class="-ml-2"
                :to="{ name: 'admin' }"
                text="Admin dashboard"
            />
        </div>

        <FormError :message="error" />

        <div v-if="!passkeys && !loadError" class="flex justify-center p-8">
            <Spinner />
        </div>

        <Empty
            v-else-if="passkeys && !(isOpen && passkeys.length)"
            class="motion-safe:animate-in fade-in animation-duration-500"
        >
            <EmptyHeader>
                <EmptyMedia variant="icon"><KeyRoundIcon /></EmptyMedia>
                <template v-if="passkeys.length">
                    <EmptyTitle>Use your passkey</EmptyTitle>
                    <EmptyDescription>
                        Admin pages stay open for
                        {{ ADMIN_ACCESS_HOURS }} hours.
                    </EmptyDescription>
                </template>
                <template v-else>
                    <EmptyTitle>Add a passkey</EmptyTitle>
                    <EmptyDescription>
                        Admin pages need one, on top of your password. It uses
                        your fingerprint, face or device PIN.
                    </EmptyDescription>
                </template>
            </EmptyHeader>
            <EmptyContent>
                <Button
                    v-if="passkeys.length"
                    :disabled="confirm.isPending.value"
                    @click="onConfirm"
                >
                    <Spinner v-if="confirm.isPending.value" />
                    Continue
                </Button>
                <Button
                    v-else
                    :disabled="add.isPending.value"
                    @click="addPasskey"
                >
                    <Spinner v-if="add.isPending.value" />
                    Add a passkey
                </Button>
            </EmptyContent>
        </Empty>

        <template v-else-if="passkeys">
            <div class="flex items-center justify-between gap-2">
                <h1 class="text-lg font-semibold">Passkeys</h1>
                <Button
                    variant="outline"
                    :disabled="add.isPending.value"
                    @click="addPasskey"
                >
                    <Spinner v-if="add.isPending.value" />
                    <PlusIcon v-else />
                    Add a passkey
                </Button>
            </div>
            <ItemGroup class="gap-2">
                <Item
                    v-for="(passkey, index) in passkeys"
                    v-bind="staggerIn(index)"
                    :key="passkey.id"
                    variant="outline"
                >
                    <ItemMedia variant="icon"><KeyRoundIcon /></ItemMedia>
                    <ItemContent>
                        <ItemTitle>
                            Added
                            {{
                                formatDate(
                                    new Date(passkey.createdAt).toISOString()
                                )
                            }}
                        </ItemTitle>
                    </ItemContent>
                    <ItemActions>
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Remove passkey"
                            @click="removingId = passkey.id"
                        >
                            <Trash2Icon />
                        </Button>
                    </ItemActions>
                </Item>
            </ItemGroup>
        </template>

        <ConfirmDialog
            :open="removingId !== null"
            title="Remove this passkey?"
            description="It won't open admin pages anymore."
            confirm-text="Remove"
            :pending="remove.isPending.value"
            @update:open="(open) => !open && (removingId = null)"
            @confirm="onRemove"
        />
    </div>
</template>
