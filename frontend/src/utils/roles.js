// src/utils/roles.js
// The backend attaches `myRole` ("owner" | "editor" | "viewer") to every document
// in the list endpoints. These helpers decide which card actions to show.
// (The server enforces the same rules, this only keeps the UI honest.)

const roleOf = (doc) => doc?.myRole ?? "owner";

// Viewers can't change anything, including the favorite star
export const canFavorite = (doc) => roleOf(doc) !== "viewer";

// Only the owner can move a document to trash
export const canTrash = (doc) => roleOf(doc) === "owner";
