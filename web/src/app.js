// Flujo de la página: «cargando» -> API -> listado, o error con reintento.
import { obtenerConciertos } from "./api.js";
import { pintarCargando, pintarError, pintarListado } from "./render.js";
import { modeloDeVista } from "./vista.js";

export async function cargarYPintar(contenedor, obtener = obtenerConciertos) {
  contenedor.setAttribute("aria-busy", "true");
  pintarCargando(contenedor);
  try {
    pintarListado(contenedor, modeloDeVista(await obtener()));
  } catch (error) {
    console.error(error);
    pintarError(contenedor, () => cargarYPintar(contenedor, obtener));
  } finally {
    contenedor.setAttribute("aria-busy", "false");
  }
}
