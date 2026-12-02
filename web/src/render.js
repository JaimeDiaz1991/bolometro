// Modelo de vista -> nodos DOM. Los datos nunca se interpretan como HTML: todo con createElement/textContent.
import { t } from "./mensajes.js";

function crear(etiqueta, atributos = {}, ...hijos) {
  const nodo = document.createElement(etiqueta);
  for (const [nombre, valor] of Object.entries(atributos)) nodo.setAttribute(nombre, valor);
  nodo.append(...hijos); // las cadenas se insertan como nodos de texto
  return nodo;
}

function enlaceExterno(url, texto, clase) {
  const a = crear("a", { href: url, rel: "noopener noreferrer", target: "_blank" }, texto);
  if (clase) a.className = clase;
  return a;
}

function itemConcierto(c) {
  const li = crear("li", { class: "concierto", "data-fecha": c.fecha },
    crear("time", { datetime: c.fecha }, c.cuando),
    crear("span", { class: "lugar" }, crear("strong", {}, c.ciudad), ` · ${c.recinto}`),
  );
  if (c.entradas) li.append(enlaceExterno(c.entradas, t("entradas"), "entradas"));
  return li;
}

function pie(vista) {
  const footer = crear("footer", { class: "fuentes" });
  if (vista.fuentes.length > 0) {
    const p = crear("p", {}, `${t("fuentes")} `);
    vista.fuentes.forEach((f, i) => {
      if (i > 0) p.append(", ");
      p.append(enlaceExterno(f.url, f.texto));
    });
    footer.append(p);
  }
  footer.append(crear("p", {}, t("actualizado", { fecha: vista.actualizado })));
  return footer;
}

export function pintarListado(contenedor, vista) {
  const vacio = crear("p", { id: "sin-conciertos", class: "vacio" }, t("sinConciertos"));
  vacio.hidden = vista.conciertos.length > 0;
  contenedor.replaceChildren(
    crear("ul", { id: "conciertos", class: "conciertos" }, ...vista.conciertos.map(itemConcierto)),
    vacio,
    pie(vista),
  );
}

export function pintarCargando(contenedor) {
  contenedor.replaceChildren(crear("p", { class: "estado" }, t("cargando")));
}

export function pintarError(contenedor, alPulsar) {
  const boton = crear("button", { type: "button", class: "reintentar" }, t("reintentar"));
  boton.addEventListener("click", alPulsar);
  contenedor.replaceChildren(crear("p", { class: "estado error" }, t("error")), boton);
}
