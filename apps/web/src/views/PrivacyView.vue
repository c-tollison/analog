<script setup lang="ts">
import { Button } from '@/components/shadcn-components/button';
import { CONTACT_EMAIL } from '@/lib/contact';

import { ArrowLeftIcon } from '@lucide/vue';
</script>

<template>
    <main class="mx-auto flex w-full max-w-lg flex-col gap-8 p-4 py-8">
        <div class="flex flex-col gap-4">
            <div>
                <Button variant="ghost" size="sm" class="-ml-2" as-child>
                    <RouterLink to="/">
                        <ArrowLeftIcon />
                        Analog
                    </RouterLink>
                </Button>
            </div>
            <h1 class="text-2xl font-semibold">Privacy</h1>
            <p class="text-muted-foreground text-sm">
                Last updated January 1, 2027
            </p>
            <p class="text-sm">
                This page explains what we collect, why, and who we share it
                with.
            </p>
        </div>

        <section class="flex flex-col gap-3 text-sm">
            <h2 class="text-lg font-semibold">What we store</h2>
            <ul class="flex list-disc flex-col gap-2 pl-5">
                <li>
                    Your name, username, email and photo. Your password is
                    scrambled, so we can't read it.
                </li>
                <li>
                    What you add: shelves, books, statuses, ratings, reviews,
                    reading goals and friends.
                </li>
                <li>
                    Your IP address and browser each time you sign in, to keep
                    accounts safe.
                </li>
            </ul>
            <p>
                We use this to run Analog, keep accounts safe, fix problems and
                make it better. We use cookies to keep you signed in and the
                site running.
            </p>
        </section>

        <section class="flex flex-col gap-3 text-sm">
            <h2 class="text-lg font-semibold">What other people see</h2>
            <ul class="flex list-disc flex-col gap-2 pl-5">
                <li>
                    Anyone signed in to Analog can see your name, username and
                    photo, and your ratings and reviews on a book's page.
                </li>
                <li>
                    They can also see your Log and public shelves. If you turn
                    off Public profile, only your friends can.
                </li>
                <li>
                    Only you and the people you add can see a private shelf.
                </li>
            </ul>
        </section>

        <section class="flex flex-col gap-3 text-sm">
            <h2 class="text-lg font-semibold">Who we share it with</h2>
            <p>
                These companies help us run Analog. The list may change as
                Analog does.
            </p>
            <ul class="flex list-disc flex-col gap-2 pl-5">
                <li>
                    <strong>PostHog</strong>, in the US, gets error reports and
                    server logs. They can include your user ID, IP address and
                    the page you were on. We take steps to keep names and emails
                    out of them. It also gets screen recordings if you say yes
                    to them.
                </li>
                <li>
                    <strong>Resend</strong> sends our emails, so it gets your
                    email address and what the email says.
                </li>
                <li>
                    <strong>Google Books</strong> and
                    <strong>Open Library</strong> look up books. We send them
                    the title or ISBN, not who asked. Book covers load from
                    them, so they can see your IP address.
                </li>
                <li>
                    <strong>Cloudflare</strong> sits between you and our server
                    and blocks attacks. Everything you send to Analog and get
                    back passes through it, along with your IP address and
                    details about your browser. It also checks that you're not a
                    bot when you sign up or ask for a new code, and stores our
                    backups. We encrypt those first.
                </li>
            </ul>
            <p>
                We may also share information if the law requires it, to protect
                Analog or the people who use it, or if someone else takes over
                running Analog.
            </p>
        </section>

        <section class="flex flex-col gap-3 text-sm">
            <h2 class="text-lg font-semibold">Screen recordings</h2>
            <p>
                We only record people who say yes, and only while they're signed
                in. We use recordings to find what's broken or confusing.
            </p>
            <ul class="flex list-disc flex-col gap-2 pl-5">
                <li>
                    A recording shows the Analog pages you open and where you
                    click and scroll. It can't see other tabs or apps.
                </li>
                <li>
                    We take steps to hide what you type, reviews, recent
                    searches and email addresses.
                </li>
                <li>
                    Names, photos, books and shelves on the page are not hidden.
                    That includes other people's, if you're looking at them.
                </li>
                <li>
                    We keep recordings for a limited time, currently 30 days.
                </li>
            </ul>
            <p>
                You can change your answer in Edit profile. Turning recordings
                off stops them right away in that tab. Other tabs and devices
                stop when you reload them.
            </p>
        </section>

        <section class="flex flex-col gap-3 text-sm">
            <h2 class="text-lg font-semibold">Keeping and deleting data</h2>
            <p>
                We keep your information for as long as we need it for the
                reasons on this page.
            </p>
            <p>
                You can delete your account in Edit profile. That removes your
                profile, shelves, Log, reviews and friends right away. A shared
                shelf you give to someone else stays, and so do book details you
                added, without your name.
            </p>
            <p>
                Some copies take longer to go. Error reports, logs and
                recordings that PostHog already has are deleted later, on its
                own schedule. Copies in our backups can take about a year. We
                may also keep some information if we need it for security or
                legal reasons.
            </p>
            <p>
                Questions? Email
                <a class="underline" :href="`mailto:${CONTACT_EMAIL}`">{{
                    CONTACT_EMAIL
                }}</a>.
            </p>
        </section>

        <section class="flex flex-col gap-3 text-sm">
            <h2 class="text-lg font-semibold">Changes to this page</h2>
            <p>
                We'll update this page as Analog changes. For example, we may
                show ads in the future. If a change affects how we use or share
                your information in a big way, we'll tell you before it starts.
            </p>
        </section>
    </main>
</template>
