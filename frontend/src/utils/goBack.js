// src/utils/goBack.js
// "Back" should return to the page the person came from (Templates, Favorites,
// a workspace...). If they opened the link directly there is no previous page
// inside the app, so fall back to My Documents.
export const goBack = (navigate, fallback = "/documents") => {
  if (window.history.state && window.history.state.idx > 0) navigate(-1);
  else navigate(fallback);
};
