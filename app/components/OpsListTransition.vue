<script lang="ts">
import { computed, defineComponent, type PropType, getTransitionRawChildren, h, TransitionGroup } from 'vue'

function motionAllowed() {
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function play(element: Element, phase: 'enter' | 'leave', done: () => void) {
  element.classList.add(`ops-list-${phase}-active`)
  const animation = element.getAnimations?.().find(effect =>
    'animationName' in effect && effect.animationName === `ops-list-${phase}`,
  )
  if (animation) void animation.finished.then(done, done)
  else done()
}

function enter(element: Element, done: () => void) {
  if (!motionAllowed()) return done()
  play(element, 'enter', done)
}

function leave(element: Element, done: () => void) {
  if (!(element instanceof HTMLElement) || !motionAllowed()) return done()
  element.inert = true
  element.style.setProperty('--ops-list-height', `${element.getBoundingClientRect().height}px`)
  if (element instanceof HTMLTableRowElement && getComputedStyle(element).display === 'table-row') {
    // A native row cannot shrink below its cells' content. Wrap only the outgoing DOM,
    // after Vue has unmounted the item, leaving the live table and its column layout intact.
    for (const cell of element.cells) {
      const content = document.createElement('div')
      content.className = 'ops-list-outgoing-cell'
      content.append(...cell.childNodes)
      cell.append(content)
      content.style.setProperty('--ops-list-cell-height', `${content.getBoundingClientRect().height}px`)
    }
  }
  play(element, 'leave', done)
}

function endEnter(element: Element) {
  element.classList.remove('ops-list-enter-active')
}
// Forward the slot directly so SSR and hydration both flatten keyed children,
// including empty v-for fragments, through Vue's TransitionGroup.
export default defineComponent({
  props: {
    tag: { type: String, required: true },
    variant: { type: String as PropType<'plain' | 'divided' | 'panel'>, default: 'plain' },
  },
  setup(props, { slots }) {
    const classes = computed(() => ['ops-list', {
      'divide-y divide-default': props.variant !== 'plain',
      sheet: props.variant === 'panel',
    }])
    if (import.meta.server) {
      return () => h(props.tag, { class: classes.value }, getTransitionRawChildren(slots.default?.() ?? []))
    }
    return () => h(TransitionGroup, {
      tag: props.tag,
      name: 'ops-list',
      class: classes.value,
      css: false,
      onEnter: enter,
      onAfterEnter: endEnter,
      onEnterCancelled: endEnter,
      onLeave: leave,
    }, slots.default)
  },
})
</script>

<style>
.ops-list:empty,
.ops-list-shell:has(.ops-list):not(:has(.ops-list > *)),
.ops-list:has(> .ops-list-leave-active) ~ .ops-list-empty,
.ops-list-shell:has(.ops-list-leave-active) ~ .ops-list-empty {
  display: none;
}

@media (prefers-reduced-motion: no-preference) {
  .ops-list-move { transition: transform 220ms ease; }
  .ops-list-enter-active { animation: ops-list-enter 160ms ease both; }
  .ops-list-leave-active {
    min-height: 0;
    overflow: clip;
    pointer-events: none;
    animation: ops-list-leave 220ms ease both;
  }
  tr.ops-list-leave-active > :is(td, th) { animation: ops-list-cell-padding 220ms ease both; }
  .ops-list-leave-active .ops-list-outgoing-cell { overflow: clip; animation: ops-list-cell-height 220ms ease both; }
}

@keyframes ops-list-enter { from { opacity: 0; } }
@keyframes ops-list-leave {
  from { max-height: var(--ops-list-height); }
  to { max-height: 0; opacity: 0; padding-block: 0; margin-block: 0; border-block-width: 0; row-gap: 0; }
}
@keyframes ops-list-cell-padding { to { padding-block: 0; border-block-width: 0; } }
@keyframes ops-list-cell-height { from { height: var(--ops-list-cell-height); } to { height: 0; } }
</style>
