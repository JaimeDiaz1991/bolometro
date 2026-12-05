// Pure helper shared by the token generator (Node) and the /design page (browser). BOLO-92.

/** Flattens a DTCG tree into [{ path: "color.bg", name: "bg", type, light, dark|undefined, description }] */
export function flattenTokens(tree, prefix = []) {
  const out = [];
  for (const [key, node] of Object.entries(tree)) {
    if (key.startsWith("$") || typeof node !== "object" || node === null) continue;
    if ("$value" in node) {
      out.push({ path: [...prefix, key].join("."), name: key, type: node.$type, light: node.$value, dark: node.$extensions?.mode?.dark, description: node.$description });
    } else {
      out.push(...flattenTokens(node, [...prefix, key]));
    }
  }
  return out;
}
