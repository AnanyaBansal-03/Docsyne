// backend/utils/editorSchema.js
// The editor's document model on the server. It MUST list the same extensions (nodes and marks)
// as the editor in the browser, otherwise anything the server doesn't know about is dropped when
// the live document is converted to the saved HTML copy.
const StarterKit = require("@tiptap/starter-kit").default || require("@tiptap/starter-kit").StarterKit;
const TextAlign = require("@tiptap/extension-text-align").default || require("@tiptap/extension-text-align").TextAlign;
const { Table, TableRow, TableCell, TableHeader } = require("@tiptap/extension-table");
const { TaskList, TaskItem } = require("@tiptap/extension-list");
const { TextStyle, Color } = require("@tiptap/extension-text-style");
const Highlight = require("@tiptap/extension-highlight").default || require("@tiptap/extension-highlight").Highlight;
const Image = require("@tiptap/extension-image").default || require("@tiptap/extension-image").Image;

const extensions = [
  StarterKit.configure({ undoRedo: false }),
  TextAlign.configure({ types: ["heading", "paragraph"] }),
  TextStyle,
  Color,
  Highlight.configure({ multicolor: true }),
  Image,
  Table,
  TableRow,
  TableHeader,
  TableCell,
  TaskList,
  TaskItem.configure({ nested: true }),
];

module.exports = { extensions };
