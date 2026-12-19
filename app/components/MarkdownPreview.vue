<script lang="ts">
import MarkdownIt from 'markdown-it'

const renderer = new MarkdownIt({ html: false, breaks: true }).disable('image')
renderer.renderer.rules.link_open = (tokens, index, options, _, self) => {
  const token = tokens[index]!
  if (/^\/(?:tasks|contacts|clients|organizations|meetings|members)\/[0-9a-f-]{36}$/i.test(token.attrGet('href') ?? '')) {
    token.attrSet('class', 'mention')
  }
  token.attrSet('rel','noreferrer noopener')
  return self.renderToken(tokens, index, options)
}
</script>

<script setup lang="ts">
const props = defineProps<{ markdown: string }>()
const html = computed(() => renderer.render(props.markdown))
</script>

<template>
  <div class="markdown wrap-anywhere space-y-3 leading-relaxed" v-html="html" />
</template>

<style scoped>
.markdown :deep(a) { color: var(--ui-primary); text-decoration: underline; }
.markdown :deep(.mention) { background: var(--ui-bg-elevated); border-radius: .25rem; padding: 0 .25rem; text-decoration: none; }
.markdown :deep(ul) { list-style: disc; padding-inline-start: 1.5em; }
.markdown :deep(ol) { list-style: decimal; padding-inline-start: 1.5em; }
.markdown :deep(:is(h1,h2,h3,h4,h5,h6)) { font-weight: 600; color: var(--ui-text-highlighted); }
.markdown :deep(h1) { font-size: 1.3em; }
.markdown :deep(h2) { font-size: 1.15em; }
.markdown :deep(pre) { overflow-x: auto; padding: .75rem; background: var(--ui-bg-muted); border-radius: .5rem; }
.markdown :deep(blockquote) { border-inline-start: 3px solid var(--ui-border-accented); padding-inline-start: .75rem; }
.markdown :deep(table) { display: block; max-width: 100%; overflow-x: auto; }
.markdown :deep(:is(td,th)) { border: 1px solid var(--ui-border); padding: .3em .6em; }
</style>
