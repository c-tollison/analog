<script setup lang="ts">
import BackButton from '@/components/BackButton.vue';
import FormError from '@/components/FormError.vue';
import { Button } from '@/components/shadcn-components/button';
import {
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from '@/components/shadcn-components/form';
import { Input } from '@/components/shadcn-components/input';
import {
    Item,
    ItemContent,
    ItemGroup,
    ItemTitle,
} from '@/components/shadcn-components/item';
import {
    NativeSelect,
    NativeSelectOption,
} from '@/components/shadcn-components/native-select';
import { Spinner } from '@/components/shadcn-components/spinner';
import { useDeleteAccount, useSharedShelves } from '@/composables/useAccount';
import { useAppForm } from '@/composables/useAppForm';
import { DeleteAccountFormSchema } from '@/lib/auth-schemas';
import { staggerIn } from '@/lib/motion';

import { ref } from 'vue';
import { useRouter } from 'vue-router';

const DELETE_SHELF = 'delete';

const router = useRouter();
const { data: shelves, error, refetch } = useSharedShelves();
const deleteAccount = useDeleteAccount();

// For each shelf ID, the new owner's ID or 'delete'.
const choices = ref<Record<string, string>>({});

const { submit, formError, isSubmitting, fieldProps } = useAppForm({
    schema: DeleteAccountFormSchema,
    initialValues: { password: '' },
    onSubmit: async ({ password }) => {
        const answers = (shelves.value ?? []).map(({ id, people }) => {
            const choice = choices.value[id];
            const newOwner = people.find((person) => person.id === choice);
            return {
                collectionId: id,
                newOwnerId: newOwner?.id ?? null,
                isAnswered: !!newOwner || choice === DELETE_SHELF,
            };
        });
        if (answers.some(({ isAnswered }) => !isAnswered)) {
            return 'Choose what happens to each shared shelf.';
        }

        try {
            await deleteAccount.mutateAsync({
                password,
                shelves: answers.map(({ collectionId, newOwnerId }) => ({
                    collectionId,
                    newOwnerId,
                })),
            });
        } catch (failure) {
            void refetch();
            throw failure;
        }
        await router.replace({ name: 'sign-up' });
    },
});
</script>

<template>
    <div class="mx-auto flex w-full max-w-lg flex-col gap-6">
        <div>
            <BackButton
                :to="{ name: 'profile-settings' }"
                text="Edit profile"
                class="-ml-2"
            />
        </div>

        <div class="grid gap-2">
            <h1 class="text-lg font-semibold">Delete account</h1>
            <p class="text-sm">
                This deletes your profile, shelves, Log, reviews and friends
                right away. It can't be undone.
            </p>
        </div>

        <FormError v-if="error && !shelves" :message="error.message" />
        <div v-else-if="!shelves" class="flex justify-center p-8">
            <Spinner class="size-6" />
        </div>
        <form
            v-else
            class="motion-safe:animate-in fade-in animation-duration-500 grid gap-6"
            novalidate
            @submit="submit"
        >
            <div v-if="shelves.length" class="grid gap-3">
                <div class="grid gap-1">
                    <h2 class="font-medium">Shared shelves</h2>
                    <p class="text-muted-foreground text-sm">
                        Other people use these. Choose a new owner, or delete
                        the shelf for everyone.
                    </p>
                </div>
                <ItemGroup class="gap-2">
                    <Item
                        v-for="(shelf, index) in shelves"
                        v-bind="staggerIn(index)"
                        :key="shelf.id"
                        variant="outline"
                    >
                        <ItemContent class="min-w-0">
                            <ItemTitle class="w-full">
                                <span class="truncate">{{ shelf.name }}</span>
                            </ItemTitle>
                        </ItemContent>
                        <NativeSelect
                            v-model="choices[shelf.id]"
                            :aria-label="`What happens to ${shelf.name}`"
                            :disabled="isSubmitting"
                            class="w-full sm:w-56"
                        >
                            <NativeSelectOption value="" disabled>
                                Choose
                            </NativeSelectOption>
                            <NativeSelectOption
                                v-for="person in shelf.people"
                                :key="person.id"
                                :value="person.id"
                            >
                                Give to {{ person.name }} (@{{
                                    person.username
                                }})
                            </NativeSelectOption>
                            <NativeSelectOption :value="DELETE_SHELF">
                                Delete shelf
                            </NativeSelectOption>
                        </NativeSelect>
                    </Item>
                </ItemGroup>
            </div>

            <FormField
                v-slot="{ componentField }"
                v-bind="fieldProps"
                name="password"
            >
                <FormItem>
                    <FormLabel>Password</FormLabel>
                    <FormControl>
                        <Input
                            type="password"
                            autocomplete="current-password"
                            v-bind="componentField"
                        />
                    </FormControl>
                    <FormMessage />
                </FormItem>
            </FormField>

            <FormError :message="formError" />

            <div>
                <Button
                    type="submit"
                    variant="destructive"
                    :disabled="isSubmitting"
                >
                    <Spinner v-if="isSubmitting" />
                    Delete my account
                </Button>
            </div>
        </form>
    </div>
</template>
