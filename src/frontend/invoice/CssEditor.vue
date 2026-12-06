<script setup lang="ts">
// A CSS editor: CodeMirror 6 with highlighting, completion of properties and
// values, bracket matching, search (⌘F), undo, and ⌘S to save now.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { css } from '@codemirror/lang-css';
import { bracketMatching, foldGutter, foldKeymap, HighlightStyle, indentOnInput, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete';
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search';
import { tags as t } from '@lezer/highlight';

const props = defineProps<{ modelValue: string }>();
const emit = defineEmits<{ 'update:modelValue': [string]; save: [] }>();
const host = ref<HTMLElement>();
let view: EditorView | null = null;

// colours from invoice.css (--cm-*), so they follow light and dark
const colors = HighlightStyle.define([
  { tag: t.comment, color: 'var(--cm-comment)', fontStyle: 'italic' },
  { tag: [t.propertyName, t.attributeName], color: 'var(--cm-prop)' },
  { tag: [t.number, t.unit, t.color], color: 'var(--cm-num)' },
  { tag: [t.keyword, t.atom, t.string, t.variableName, t.constant(t.name)], color: 'var(--cm-value)' },
  { tag: [t.className, t.tagName, t.labelName, t.typeName, t.definitionKeyword, t.modifier], color: 'var(--cm-sel)' },
  { tag: [t.punctuation, t.separator, t.bracket, t.brace], color: 'var(--cm-punct)' },
]);

onMounted(() => {
  view = new EditorView({
    parent: host.value!,
    state: EditorState.create({
      doc: props.modelValue,
      extensions: [
        lineNumbers(), foldGutter(), highlightActiveLine(), highlightActiveLineGutter(), drawSelection(),
        history(), indentOnInput(), bracketMatching(), closeBrackets(), autocompletion(), search({ top: true }), highlightSelectionMatches(),
        indentUnit.of('  '), EditorState.tabSize.of(2),
        css(), syntaxHighlighting(colors),
        keymap.of([
          { key: 'Mod-s', preventDefault: true, run: () => { emit('save'); return true; } },
          ...closeBracketsKeymap, ...completionKeymap, ...searchKeymap, ...foldKeymap, ...historyKeymap, ...defaultKeymap, indentWithTab,
        ]),
        EditorView.updateListener.of((u) => { if (u.docChanged) emit('update:modelValue', u.state.doc.toString()); }),
        EditorView.contentAttributes.of({ spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off' }),
      ],
    }),
  });
});

// a change from outside (the file edited in another app) replaces the text
watch(() => props.modelValue, (v) => {
  if (view && v !== view.state.doc.toString()) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: v } });
});

onBeforeUnmount(() => { view?.destroy(); view = null; });
</script>

<template>
  <div ref="host" class="cssed"></div>
</template>
