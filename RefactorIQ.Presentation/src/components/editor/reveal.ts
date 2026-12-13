import type { EditorRange } from './markers';
import { monaco } from './monacoSetup';

/*
 * "Go to" support shared by CodeEditor and DiffViewer: scroll to a range, select it and mark
 * its first line, so the user sees at once where a finding or a diagnostic is.
 */

type CodeEditorInstance = monaco.editor.ICodeEditor;

// One decoration collection per editor, so the previous line mark can be replaced or removed.
const lineMarks = new WeakMap<CodeEditorInstance, monaco.editor.IEditorDecorationsCollection>();

function markLine(editor: CodeEditorInstance, line: number): void {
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

/** True when `line` of the editor is inside the visible part of the page (below the top bar). */
function isLineOnScreen(editor: CodeEditorInstance, line: number): boolean {
  const editorNode = editor.getDomNode();
  const spot = editor.getScrolledVisiblePosition({ lineNumber: line, column: 1 });
  if (editorNode === null || spot === null) {
    return false;
  }
  // The page scrolls inside <main>; whatever lies above its top edge is covered by the top bar.
  const pageTop = editorNode.closest('main')?.getBoundingClientRect().top ?? 0;
  const lineTop = editorNode.getBoundingClientRect().top + spot.top;
  return lineTop >= pageTop && lineTop + spot.height <= window.innerHeight;
}

/**
 * Scrolls the editor to `range`, selects it and marks its first line. If that line is then still
 * outside the visible page (the editor itself is scrolled away), the editor is brought back.
 */
export function revealRange(editor: CodeEditorInstance, range: EditorRange): void {
  const model = editor.getModel();
  if (model === null) {
    return;
  }
  // validateRange clamps positions that lie outside the text instead of throwing.
  const target = model.validateRange(
    new monaco.Range(range.startLine, range.startColumn, range.endLine, range.endColumn),
  );
  editor.setSelection(target);
  editor.revealRangeInCenterIfOutsideViewport(target);
  markLine(editor, target.startLineNumber);
  if (!isLineOnScreen(editor, target.startLineNumber)) {
    editor.getContainerDomNode().scrollIntoView({ block: 'nearest' });
  }
}

/** Removes the line mark left by revealRange. */
export function clearReveal(editor: CodeEditorInstance): void {
  lineMarks.get(editor)?.clear();
}
