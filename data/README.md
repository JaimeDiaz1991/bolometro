# Datos

Aquí viven los datos de conciertos que recopila el agente `investigador` (JSON versionado en git).
Cada registro debe llevar su fuente (URL) y la fecha en que se comprobó. Todas las URLs (`fuente`, `fuentes[]` y
`url_entradas`) deben ser `https://` (`url_entradas` puede ser `null`); `python3 -m pytest -q` lo valida.
