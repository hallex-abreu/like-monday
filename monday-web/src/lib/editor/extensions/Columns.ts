import { Node, mergeAttributes } from "@tiptap/core";
import type { Command, CommandProps, RawCommands } from "@tiptap/core";
import { Fragment, Slice } from "@tiptap/pm/model";
import type { Node as ProseMirrorNode, Schema } from "@tiptap/pm/model";

/**
 * Extensão Columns — layout em colunas estrutural (não CSS multi-column).
 *
 * Substitui o hack anterior que usava `setContent` com `<div style="column-count">`,
 * que descartava a estrutura ProseMirror e aninhava divs ao re-aplicar.
 *
 * Define dois nodes:
 * - `columns` (block, content="column+", isolating): o container. Atributo `count`.
 * - `column`  (block, content="block+"): um slot editável independente.
 *
 * Comandos expostos via `editor.commands.*`:
 * - setColumns(count)   — distribui o conteúdo entre `count` colunas
 * - removeColumns()     — extrai o conteúdo de volta para parágrafos irmãos
 * - addColumn()         — adiciona uma coluna (max 3)
 * - removeColumn()      — remove uma coluna (min 2)
 */

/** Distribui `blocks` em `target` colunas, round-robin preservando ordem. */
function distributeIntoColumns(
  blocks: ProseMirrorNode[],
  target: number,
  schema: Schema,
): ProseMirrorNode[] {
  const columnType = schema.nodes["column"]!;
  const cols: ProseMirrorNode[] = Array.from({ length: target }, () =>
    columnType.createAndFill()!,
  );
  blocks.forEach((node, idx) => {
    const colIdx = idx % target;
    cols[colIdx] = cols[colIdx].copy(
      Fragment.fromArray([...cols[colIdx].content.content, node]),
    );
  });
  return cols;
}

/** Coleta os blocks de um node `columns` (de todas as suas `column` filhas) na ordem. */
function flattenColumns(parent: ProseMirrorNode): ProseMirrorNode[] {
  const blocks: ProseMirrorNode[] = [];
  for (let i = 0; i < parent.childCount; i++) {
    const col = parent.child(i);
    for (let j = 0; j < col.childCount; j++) {
      blocks.push(col.child(j));
    }
  }
  return blocks;
}

/**
 * Substitui o range [from, to] por uma sequência de nodes. `tr.replaceRangeWith`
 * só aceita um único Node; usamos `tr.replace` com um `Slice` para
 * múltiplos nodes irmãos.
 */
function replaceRangeWithNodes(
  tr: { replace: (from: number, to: number, slice: Slice) => unknown },
  from: number,
  to: number,
  nodes: ProseMirrorNode[],
): void {
  if (nodes.length === 1) {
    tr.replace(from, to, new Slice(Fragment.from(nodes[0]!), 0, 0));
    return;
  }
  tr.replace(from, to, new Slice(Fragment.fromArray(nodes), 0, 0));
}

const setColumns: (count: 2 | 3) => Command = (count) =>
  (props: CommandProps) => {
    const { state, tr, dispatch, editor } = props;
    const target = Math.max(2, Math.min(3, count));
    const { $from, from, to } = state.selection;
    const schema = editor.schema;

    // 1) Se o cursor está dentro de um node `columns`, redistribui in-place.
    let columnsDepth = -1;
    for (let d = $from.depth; d > 0; d--) {
      if ($from.node(d).type.name === "columns") {
        columnsDepth = d;
        break;
      }
    }

    if (columnsDepth !== -1) {
      const parent = $from.node(columnsDepth);
      const blocks = flattenColumns(parent);
      const cols = distributeIntoColumns(blocks, target, schema);
      if (dispatch) {
        const pos = $from.before(columnsDepth);
        tr.replaceRangeWith(
          pos,
          pos + parent.nodeSize,
          schema.nodes["columns"]!.create({ count: target }, cols),
        );
      }
      return true;
    }

    // 2) Caso comum: range de seleção ou bloco atual.
    const collected: ProseMirrorNode[] = [];
    const start = from === to ? $from.before() : from;
    const end = from === to ? $from.after() : to;

    state.doc.nodesBetween(start, end, (node, pos) => {
      if (pos < start || pos + node.nodeSize > end) return;
      if (node.isBlock && node.type.name !== "columns") {
        collected.push(node);
      }
    });

    if (collected.length === 0) {
      // Doc vazio ou seleção estranha — cria parágrafos vazios.
      const paragraphType = schema.nodes["paragraph"]!;
      for (let i = 0; i < target; i++) {
        collected.push(paragraphType.create());
      }
    }

    const cols = distributeIntoColumns(collected, target, schema);
    const newNode = schema.nodes["columns"]!.create({ count: target }, cols);

    if (dispatch) {
      tr.replaceRangeWith(start, end, newNode);
    }
    return true;
  };

const removeColumns: Command = (props: CommandProps) => {
  const { state, tr, dispatch } = props;
  const { $from } = state.selection;
  let depth = -1;
  for (let d = $from.depth; d > 0; d--) {
    if ($from.node(d).type.name === "columns") {
      depth = d;
      break;
    }
  }
  if (depth === -1) return false;

  const parent = $from.node(depth);
  const blocks = flattenColumns(parent);

  if (dispatch) {
    const pos = $from.before(depth);
    replaceRangeWithNodes(tr, pos, pos + parent.nodeSize, blocks);
  }
  return true;
};

const addColumn: Command = (props: CommandProps) => {
  const { state, tr, dispatch, editor } = props;
  const { $from } = state.selection;
  const schema = editor.schema;
  let depth = -1;
  for (let d = $from.depth; d > 0; d--) {
    if ($from.node(d).type.name === "columns") {
      depth = d;
      break;
    }
  }
  if (depth === -1) return false;

  const parent = $from.node(depth);
  const current = (parent.attrs["count"] as number) ?? parent.childCount;
  if (current >= 3) return false;
  const newCount = current + 1;

  const blocks = flattenColumns(parent);
  const cols = distributeIntoColumns(blocks, newCount, schema);

  if (dispatch) {
    const pos = $from.before(depth);
    tr.replaceRangeWith(
      pos,
      pos + parent.nodeSize,
      schema.nodes["columns"]!.create({ count: newCount }, cols),
    );
  }
  return true;
};

const removeColumn: Command = (props: CommandProps) => {
  const { state, tr, dispatch, editor } = props;
  const { $from } = state.selection;
  const schema = editor.schema;
  let depth = -1;
  for (let d = $from.depth; d > 0; d--) {
    if ($from.node(d).type.name === "columns") {
      depth = d;
      break;
    }
  }
  if (depth === -1) return false;

  const parent = $from.node(depth);
  const current = (parent.attrs["count"] as number) ?? parent.childCount;
  if (current <= 2) return false;
  const newCount = current - 1;

  const blocks = flattenColumns(parent);
  const cols = distributeIntoColumns(blocks, newCount, schema);

  if (dispatch) {
    const pos = $from.before(depth);
    tr.replaceRangeWith(
      pos,
      pos + parent.nodeSize,
      schema.nodes["columns"]!.create({ count: newCount }, cols),
    );
  }
  return true;
};

/**
 * Cast necessário porque Tiptap v3 tipa `RawCommands` estritamente e não
 * há como estender commands customizados sem module augmentation. O
 * comportamento em runtime é correto: `editor.commands.setColumns(n)` funciona.
 */
const columnsCommands = {
  setColumns,
  removeColumns,
  addColumn,
  removeColumn,
} as unknown as Partial<RawCommands>;

export const Columns = Node.create({
  name: "columns",

  group: "block",

  // Aceita 1+ columns. A quantidade "lógica" fica no atributo `count`.
  content: "column+",

  defining: true,
  isolating: true,

  addAttributes() {
    return {
      count: {
        default: 2,
        parseHTML: (element) => {
          const n = Number((element as HTMLElement).getAttribute("data-count"));
          return Number.isFinite(n) && n > 0 ? n : 2;
        },
        renderHTML: (attributes) => ({
          "data-count": String((attributes as { count?: number }).count ?? 2),
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="columns"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "columns",
        class: "editor-columns",
      }),
      0,
    ];
  },

  addCommands() {
    return columnsCommands;
  },
});

/**
 * Node `column` — um slot editável dentro de `columns`.
 */
export const Column = Node.create({
  name: "column",

  group: "block",

  content: "block+",

  defining: true,

  parseHTML() {
    return [{ tag: 'div[data-type="column"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "column",
        class: "editor-column",
      }),
      0,
    ];
  },
});

export default Columns;
