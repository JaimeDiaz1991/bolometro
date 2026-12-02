// Flujo de la página: «cargando» -> API -> listado, o error con reintento.
import { fetchConcerts } from "./api.js";
import { renderError, renderList, renderLoading } from "./render.js";
import { toViewModel } from "./view.js";

/**
 * Pinta el listado en `container`. Con `focus: true` (al reintentar) lleva el foco al contenedor al
 * terminar, para que el lector de pantalla no lo pierda al desaparecer el botón; en la carga inicial no.
 */
export async function loadAndRender(container, fetcher = fetchConcerts, { focus = false } = {}) {
  container.setAttribute("aria-busy", "true");
  renderLoading(container);
  try {
    renderList(container, toViewModel(await fetcher()));
  } catch (error) {
    console.error(error);
    renderError(container, () => loadAndRender(container, fetcher, { focus: true }));
  } finally {
    container.setAttribute("aria-busy", "false");
    if (focus) {
      if (!container.hasAttribute("tabindex")) container.setAttribute("tabindex", "-1");
      container.focus();
    }
  }
}
