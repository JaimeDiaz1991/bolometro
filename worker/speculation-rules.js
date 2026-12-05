// Reglas de Speculation Rules (BOLO-90). Se sirven como recurso externo (/speculationrules.json) y se anuncian con
// la cabecera `Speculation-Rules`, sin <script> inline. href_matches "/*" limita a mismo origen; /api queda fuera.
export const SPECULATION_RULES = {
  prerender: [
    {
      where: {
        and: [
          { href_matches: "/*" },
          { or: [{ href_matches: "/bands/*" }, { href_matches: "/conciertos/*" }, { href_matches: "/en/bands/*" }, { href_matches: "/en/conciertos/*" }] },
          { not: { href_matches: "/api/*" } },
          { not: { selector_matches: "[rel~=nofollow], [target=_blank]" } },
        ],
      },
      eagerness: "conservative",
    },
  ],
};
