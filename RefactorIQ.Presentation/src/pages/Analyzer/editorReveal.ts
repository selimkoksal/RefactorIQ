import { monaco } from '../../components/editor/monacoSetup';
import type { SourceRange } from './analyzerModel';

/*
 * "Go to finding": selects a range in the editor that shows the original code and marks its
 * first line. The shared CodeEditor can only scroll to a line, so this helper looks up the
 * Monaco editor that lives inside a given element and drives it directly.
 */

type CodeEditor = monaco.editor.ICodeEditor;

// One decoration collection per editor, so the previous mark can be replaced or removed.
const lineMarks = new WeakMap<CodeEditor, monaco.editor.IEditorDecorationsCollection>();

/** The editor showing the original code inside `container`: a diff editor's left side, or a plain editor. */
function findSourceEditor(container: HTMLElement | null): CodeEditor | undefined {
  if (container === null) {
    return undefined;
  }
  const diffEditor = monaco.editor
    .getDiffEditors()
    .find((candidate) => container.contains(candidate.getContainerDomNode()));
  if (diffEditor) {
    return diffEditor.getOriginalEditor();
  }
  return monaco.editor.getEditors().find((candidate) => container.contains(candidate.getContainerDomNode()));
}

function markLine(editor: CodeEditor, line: number): void {
  const decorations: monaco.editor.IModelDeltaDecoration[] = [
    {
      range: new monaco.Range(line, 1, line, 1),
      options: {
        isWholeLine: true,
        className: 'riq-line-highlight',
        linesDecorationsClassName: 'riq-line-highlight-gutter',
      },
    },
  ];
  const existing = lineMarks.get(editor);
  if (existing) {
    existing.set(decorations);
  } else {
    lineMarks.set(editor, editor.createDecorationsCollection(decorations));
  }
}

/** Scrolls to `range`, selects it and marks its first line. Does nothing while no editor is mounted. */
export function revealRange(container: HTMLElement | null, range: SourceRange): void {
  const editor = findSourceEditor(container);
  const model = editor?.getModel();
  if (!editor || !model) {
    return;
  }
  // validateRange clamps positions that lie outside the text instead of throwing.
  const target = model.validateRange(
    new monaco.Range(range.startLine, range.startColumn, range.endLine, range.endColumn),
  );
  editor.setSelection(target);
  editor.revealRangeInCenterIfOutsideViewport(target);
  markLine(editor, target.startLineNumber);
}

/** Removes the line mark left by revealRange. */
export function clearReveal(container: HTMLElement | null): void {
  const editor = findSourceEditor(container);
  if (editor) {
    lineMarks.get(editor)?.clear();
  }
}
