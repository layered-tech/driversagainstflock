<template>
    <div
        class="flex min-h-full flex-col bg-daf-surface-page text-daf-text-primary"
    >
        <DafSiteHead />

        <DafSiteHeader
            :links="headerLinks"
            cta-href="/map"
            cta-label="Open Full Map"
            home-href="/"
        />

        <main>
            <section class="border-b border-daf-border">
                <div
                    class="mx-auto max-w-[var(--width-wide)] px-6 py-14 lg:py-[72px]"
                >
                    <Link
                        class="mb-6 inline-flex items-center gap-2 text-daf-body-sm font-semibold text-daf-text-secondary no-underline hover:text-daf-text-primary"
                        href="/"
                    >
                        <DafIcon name="chevron-left" size="16" stroke="2.2" />
                        Back to home
                    </Link>

                    <div
                        class="mb-4 font-mono text-daf-label font-bold uppercase tracking-[var(--ls-label)] text-daf-text-brand"
                    >
                        Legal
                    </div>
                    <h1
                        class="m-0 text-balance font-display text-daf-display-lg font-bold tracking-[var(--ls-display)] text-daf-text-primary"
                    >
                        {{ document.title }}
                    </h1>
                    <p
                        class="mb-0 mt-[18px] max-w-[60ch] text-daf-body-lg text-daf-text-secondary"
                    >
                        {{ document.intro }}
                    </p>
                    <div class="mt-5 flex flex-wrap gap-2">
                        <DafBadge
                            v-for="label in document.badgeLabels"
                            :key="label"
                            tone="ghost"
                            >{{ label }}</DafBadge
                        >
                    </div>
                </div>
            </section>

            <section class="border-b border-daf-border">
                <div class="mx-auto max-w-[var(--width-wide)] px-6 py-14">
                    <div
                        class="mb-5 font-mono text-daf-label font-bold uppercase tracking-[var(--ls-label)] text-daf-text-tertiary"
                    >
                        The short version
                    </div>
                    <div class="grid gap-5 md:grid-cols-3">
                        <DafCard
                            v-for="item in document.summary"
                            :key="item.title"
                            :padded="false"
                            class="p-6"
                        >
                            <span
                                class="mb-3.5 flex size-[42px] items-center justify-center rounded-dafMd bg-[var(--brand-soft)] text-daf-text-brand"
                            >
                                <DafIcon name="check" size="20" stroke="2.4" />
                            </span>
                            <h2
                                class="m-0 mb-1.5 font-display text-daf-h3 font-semibold tracking-[var(--ls-heading)] text-daf-text-primary"
                            >
                                {{ item.title }}
                            </h2>
                            <p
                                class="m-0 text-daf-body text-daf-text-secondary"
                            >
                                {{ item.body }}
                            </p>
                        </DafCard>
                    </div>
                </div>
            </section>

            <section>
                <div
                    class="mx-auto grid max-w-[var(--width-wide)] gap-12 px-6 py-16 lg:grid-cols-[240px_1fr] lg:gap-14 lg:py-[88px]"
                >
                    <nav
                        :aria-label="document.title + ' sections'"
                        class="hidden flex-col gap-0.5 self-start lg:sticky lg:top-24 lg:flex"
                    >
                        <div
                            class="mb-3 font-mono text-daf-label font-bold uppercase tracking-[var(--ls-label)] text-daf-text-tertiary"
                        >
                            On this page
                        </div>
                        <a
                            v-for="section in document.sections"
                            :key="section.id"
                            :href="`#${section.id}`"
                            class="py-1.5 text-daf-body-sm leading-[1.4] text-daf-text-secondary no-underline hover:text-daf-text-primary"
                        >
                            {{ section.title }}
                        </a>
                    </nav>

                    <div class="min-w-0">
                        <section
                            v-for="section in document.sections"
                            :id="section.id"
                            :key="section.id"
                            class="mb-11 scroll-mt-24 border-b border-daf-border pb-11"
                        >
                            <h2
                                class="m-0 mb-[18px] font-display text-daf-h2 font-bold tracking-[var(--ls-heading)] text-daf-text-primary"
                            >
                                {{ section.title }}
                            </h2>

                            <template
                                v-for="(block, index) in section.blocks"
                                :key="`${section.id}-${index}`"
                            >
                                <h3
                                    v-if="block.type === 'heading'"
                                    class="mb-2.5 mt-5 font-display text-daf-h3 font-semibold tracking-[var(--ls-heading)] text-daf-text-primary"
                                >
                                    {{ block.text }}
                                </h3>
                                <p
                                    v-else-if="block.type === 'paragraph'"
                                    class="mb-3.5 mt-0 text-daf-body text-daf-text-secondary"
                                >
                                    {{ block.text }}
                                </p>
                                <ul
                                    v-else-if="block.type === 'list'"
                                    class="mb-3.5 mt-0 flex list-disc flex-col gap-2 pl-6 text-daf-body text-daf-text-secondary"
                                >
                                    <li v-for="item in block.items" :key="item">
                                        {{ item }}
                                    </li>
                                </ul>
                            </template>
                        </section>

                        <DafCard
                            id="contact"
                            :padded="false"
                            class="scroll-mt-24 p-6 sm:p-8"
                        >
                            <h2
                                class="m-0 mb-2.5 font-display text-daf-h3 font-bold tracking-[var(--ls-heading)] text-daf-text-primary"
                            >
                                {{ document.contactHeading }}
                            </h2>
                            <p
                                class="mb-2 mt-0 text-daf-body text-daf-text-secondary"
                            >
                                {{ document.contactText }}
                                <a
                                    :href="'mailto:' + supportEmail"
                                    class="text-daf-text-brand no-underline hover:underline"
                                    >{{ supportEmail }}</a
                                >.
                            </p>
                            <p
                                class="m-0 text-daf-body-sm text-daf-text-tertiary"
                            >
                                Drivers Against Flock is operated by
                                LayeredTech, LLC.
                            </p>
                        </DafCard>
                    </div>
                </div>
            </section>
        </main>

        <DafSiteFooter :links="footerLinks" />
    </div>
</template>

<script setup>
import DafBadge from '@/Components/Daf/DafBadge.vue';
import DafCard from '@/Components/Daf/DafCard.vue';
import DafIcon from '@/Components/Daf/DafIcon.vue';
import DafSiteFooter from '@/Components/Daf/DafSiteFooter.vue';
import DafSiteHead from '@/Components/Daf/DafSiteHead.vue';
import DafSiteHeader from '@/Components/Daf/DafSiteHeader.vue';
import { Link } from '@inertiajs/vue3';
import { computed } from 'vue';
import {
    legalDocument,
    supportEmail,
} from '../../../../packages/legal/documents.js';

const props = defineProps({ kind: { type: String, required: true } });
const document = computed(() =>
    legalDocument(props.kind, 'driversagainstflock'),
);

const headerLinks = [
    { label: 'John Doe', href: '/#johndoe' },
    { label: 'How it works', href: '/#how' },
    { label: 'Android Auto', href: '/#android-auto' },
    { label: 'Apps', href: '/#apps' },
    { label: 'FAQ', href: '/#faq' },
    { label: 'Hotlist', href: '/hotlist' },
    { label: 'Contribute', href: '/help' },
];

const footerLinks = [
    { label: 'How it works', href: '/#how' },
    { label: 'Full map', href: '/map' },
    { label: 'Apps', href: '/#apps' },
    { label: 'FAQ', href: '/#faq' },
    { label: 'Help', href: '/help' },
];
</script>
